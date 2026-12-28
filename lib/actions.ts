"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAuth } from "./auth";
import {
  clientInUse,
  convertQuote,
  deleteClientRow,
  deleteInvoiceRow,
  deleteQuoteRow,
  getClient,
  getInvoice,
  getQuote,
  insertClient,
  insertInvoice,
  insertQuote,
  updateClient,
  updateInvoiceDraft,
  updateInvoiceReminder,
  updateInvoiceStatus,
  updateQuote,
  updateQuoteStatus,
  updateWorkspaceSettings,
} from "./db";
import type { InvoiceStatus, Quote, QuoteStatus } from "./db";
import {
  clientLimitReached,
  documentLimitReached,
  getOrigin,
  getPlanWithUsage,
  isStripeConfigured,
} from "./billing";
import { CURRENCIES, addDays, round2, todayISO } from "./calc";
import { sendEmail, textToEmailHtml } from "./email";
import type { MailResult } from "./email";
import { buildInvoiceEmail, buildQuoteEmail } from "./email-templates";

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "").trim();
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

function num(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function validDate(raw: string): string | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

function parseItems(raw: FormDataEntryValue | null): ReturnType<
  typeof buildItems
> {
  return buildItems(raw);
}

function buildItems(raw: FormDataEntryValue | null) {
  try {
    const arr = JSON.parse(String(raw ?? "[]"));
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x) =>
          x &&
          typeof x.description === "string" &&
          x.description.trim() !== ""
      )
      .map((x) => ({
        id: crypto.randomUUID(),
        description: String(x.description).trim().slice(0, 200),
        quantity: Math.max(0, round2(num(x.quantity))),
        rate: Math.max(0, round2(num(x.rate))),
      }));
  } catch {
    return [];
  }
}

function touch(): void {
  revalidatePath("/", "layout");
}

/* ---------------------------------- Clients --------------------------------- */

export async function saveClient(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const name = str(formData, "name").slice(0, 120);
  if (!name) redirect("/clients?error=name");

  const data = {
    name,
    company: str(formData, "company").slice(0, 120),
    email: str(formData, "email").slice(0, 160),
    phone: str(formData, "phone").slice(0, 60),
    address: str(formData, "address").slice(0, 400),
  };

  if (id) {
    const ok = await updateClient(workspace.id, id, data);
    if (!ok) redirect("/clients");
  } else {
    const { plan, usage } = await getPlanWithUsage(workspace);
    if (clientLimitReached(plan, usage.clients)) {
      redirect("/clients/new?error=limit");
    }
    await insertClient(workspace.id, data);
  }

  touch();
  redirect("/clients");
}

export async function deleteClient(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const client = await getClient(workspace.id, id);
  if (!client) redirect("/clients");

  if (await clientInUse(workspace.id, id)) {
    redirect("/clients?error=in-use");
  }

  await deleteClientRow(workspace.id, id);
  touch();
  redirect("/clients");
}

/* ---------------------------------- Quotes ---------------------------------- */

export async function saveQuote(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const errorPath = id
    ? `/quotes/${id}/edit?error=missing`
    : "/quotes/new?error=missing";

  const clientId = str(formData, "clientId");
  const client = await getClient(workspace.id, clientId);
  const items = parseItems(formData.get("items"));
  if (!client || items.length === 0) redirect(errorPath);

  const issueDate = validDate(str(formData, "issueDate")) ?? todayISO();
  const expiryDate =
    validDate(str(formData, "expiryDate")) ?? addDays(issueDate, 30);
  const taxRate = clamp(num(formData.get("taxRate")), 0, 100);
  const notes = str(formData, "notes").slice(0, 2000);
  const terms = str(formData, "terms").slice(0, 2000);

  const data = {
    clientId,
    issueDate,
    expiryDate,
    items,
    taxRate,
    notes,
    terms,
  };

  let savedId = id;

  if (id) {
    const quote = await getQuote(workspace.id, id);
    if (!quote) redirect("/quotes");
    if (quote.invoiceId) redirect(`/quotes/${quote.id}`);
    const ok = await updateQuote(workspace.id, id, data);
    if (!ok) redirect(`/quotes/${id}`);
  } else {
    const { plan, usage } = await getPlanWithUsage(workspace);
    if (documentLimitReached(plan, usage.documents)) {
      redirect("/quotes/new?error=limit");
    }
    const quote = await insertQuote(workspace.id, data);
    savedId = quote.id;
  }

  touch();
  redirect(`/quotes/${savedId}`);
}

export async function setQuoteStatus(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const status = str(formData, "status");
  const allowed: QuoteStatus[] = ["draft", "sent", "accepted", "declined"];
  const quote = await getQuote(workspace.id, id);
  if (!quote) redirect("/quotes");

  if (allowed.includes(status as QuoteStatus)) {
    await updateQuoteStatus(workspace.id, id, status as QuoteStatus);
    touch();
  }
  redirect(`/quotes/${id}`);
}

export async function emailQuote(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const quote = await getQuote(workspace.id, id);
  if (!quote) redirect("/quotes");

  const client = await getClient(workspace.id, quote.clientId);
  if (!client?.email) redirect(`/quotes/${id}?error=email`);

  const message = buildQuoteEmail(quote, client, workspace.settings);
  const result = await sendEmail({
    to: client.email,
    subject: message.subject,
    text: message.text,
    html: message.html,
    replyTo: workspace.settings.email || undefined,
  });
  if (!result.ok) redirect(`/quotes/${id}?error=mail`);

  // The first email turns a draft quote into a sent quote.
  if (quote.status === "draft") {
    await updateQuoteStatus(workspace.id, id, "sent");
  }
  touch();
  redirect(`/quotes/${id}?sent=email`);
}

export async function convertQuoteToInvoice(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  if (!(await getQuote(workspace.id, id))) redirect("/quotes");
  const { plan, usage } = await getPlanWithUsage(workspace);
  if (documentLimitReached(plan, usage.documents)) {
    redirect(`/quotes/${id}?error=limit`);
  }
  const result = await convertQuote(workspace.id, id);
  if (result.status === "missing") redirect("/quotes");

  touch();
  if (result.status === "created") {
    redirect(`/invoices/${result.invoiceId}?created=1`);
  }
  redirect(`/invoices/${result.invoiceId}`);
}

export async function deleteQuote(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const quote = await getQuote(workspace.id, id);
  if (
    quote &&
    !quote.invoiceId &&
    (quote.status === "draft" || quote.status === "declined")
  ) {
    await deleteQuoteRow(workspace.id, id);
    touch();
  }
  redirect("/quotes");
}

/* --------------------------------- Invoices --------------------------------- */

export async function saveInvoice(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const errorPath = id
    ? `/invoices/${id}/edit?error=missing`
    : "/invoices/new?error=missing";

  const clientId = str(formData, "clientId");
  const client = await getClient(workspace.id, clientId);
  const items = parseItems(formData.get("items"));
  if (!client || items.length === 0) redirect(errorPath);

  const issueDate = validDate(str(formData, "issueDate")) ?? todayISO();
  const dueDate =
    validDate(str(formData, "dueDate")) ??
    addDays(issueDate, workspace.settings.paymentTermsDays);
  const taxRate = clamp(num(formData.get("taxRate")), 0, 100);
  const notes = str(formData, "notes").slice(0, 2000);
  const terms = str(formData, "terms").slice(0, 2000);

  const data = {
    clientId,
    issueDate,
    dueDate,
    items,
    taxRate,
    notes,
    terms,
  };

  let savedId = id;

  if (id) {
    const invoice = await getInvoice(workspace.id, id);
    if (!invoice) redirect("/invoices");
    if (invoice.status !== "draft") redirect(`/invoices/${id}`);
    const ok = await updateInvoiceDraft(workspace.id, id, data);
    if (!ok) redirect(`/invoices/${id}`);
  } else {
    const { plan, usage } = await getPlanWithUsage(workspace);
    if (documentLimitReached(plan, usage.documents)) {
      redirect("/invoices/new?error=limit");
    }
    const invoice = await insertInvoice(workspace.id, data);
    savedId = invoice.id;
  }

  touch();
  redirect(`/invoices/${savedId}`);
}

export async function setInvoiceStatus(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const status = str(formData, "status");
  const invoice = await getInvoice(workspace.id, id);
  if (!invoice) redirect("/invoices");

  if (status === "sent" || status === "paid" || status === "draft") {
    const next = status as InvoiceStatus;
    const paidAt = next === "paid" ? invoice.paidAt ?? todayISO() : null;
    await updateInvoiceStatus(workspace.id, id, next, paidAt);
    touch();
  }
  redirect(`/invoices/${id}`);
}

export async function emailInvoice(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const invoice = await getInvoice(workspace.id, id);
  if (!invoice) redirect("/invoices");

  const client = await getClient(workspace.id, invoice.clientId);
  if (!client?.email) redirect(`/invoices/${id}?error=email`);

  const payUrl =
    isStripeConfigured() && invoice.payToken
      ? `${await getOrigin()}/pay/${invoice.payToken}`
      : undefined;
  const message = buildInvoiceEmail(
    invoice,
    client,
    workspace.settings,
    payUrl
  );
  const result = await sendEmail({
    to: client.email,
    subject: message.subject,
    text: message.text,
    html: message.html,
    replyTo: workspace.settings.email || undefined,
  });
  if (!result.ok) redirect(`/invoices/${id}?error=mail`);

  // The first email turns a draft invoice into a sent invoice.
  if (invoice.status === "draft") {
    await updateInvoiceStatus(workspace.id, id, "sent", null);
  }
  touch();
  redirect(`/invoices/${id}?sent=email`);
}

export async function remindInvoice(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const updated = await updateInvoiceReminder(workspace.id, id);
  if (updated) touch();
}

/** Sends the reminder text from the dialog and records it on the invoice. */
export async function sendInvoiceReminder(
  formData: FormData
): Promise<MailResult> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const invoice = await getInvoice(workspace.id, id);
  if (!invoice) return { ok: false, error: "This invoice was not found." };
  if (invoice.status === "paid") {
    return { ok: false, error: "This invoice is already paid." };
  }

  const client = await getClient(workspace.id, invoice.clientId);
  if (!client?.email) {
    return { ok: false, error: "This client has no email address yet." };
  }

  const subject =
    str(formData, "subject").slice(0, 200) ||
    `Payment reminder: invoice ${invoice.number} from ${workspace.settings.businessName}`;
  let body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  if (!body) return { ok: false, error: "Write a message before you send it." };

  // Every reminder offers the public pay link, even if the text was edited.
  const payUrl =
    isStripeConfigured() && invoice.payToken
      ? `${await getOrigin()}/pay/${invoice.payToken}`
      : "";
  if (payUrl && !body.includes(payUrl)) {
    body = `${body}\n\nPay online: ${payUrl}`;
  }

  const result = await sendEmail({
    to: client.email,
    subject,
    text: body,
    html: textToEmailHtml(body),
    replyTo: workspace.settings.email || undefined,
  });
  if (!result.ok) return { ok: false, error: result.error };

  await updateInvoiceReminder(workspace.id, id);
  touch();
  return { ok: true };
}

export async function deleteInvoice(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const id = str(formData, "id");
  const invoice = await getInvoice(workspace.id, id);
  if (invoice && invoice.status === "draft") {
    await deleteInvoiceRow(workspace.id, id);
    touch();
  }
  redirect("/invoices");
}

/* --------------------------------- Settings --------------------------------- */

export async function saveSettings(formData: FormData): Promise<void> {
  const { workspace } = await requireAuth();
  const s = { ...workspace.settings };

  s.businessName =
    str(formData, "businessName").slice(0, 120) || s.businessName;
  s.email = str(formData, "email").slice(0, 160);
  s.phone = str(formData, "phone").slice(0, 60);
  s.address = str(formData, "address").slice(0, 400);

  const currency = str(formData, "currency");
  if (CURRENCIES.some((c) => c.code === currency)) s.currency = currency;

  s.defaultTaxRate = clamp(num(formData.get("defaultTaxRate")), 0, 100);
  s.quotePrefix = str(formData, "quotePrefix").slice(0, 8);
  s.invoicePrefix = str(formData, "invoicePrefix").slice(0, 8);
  s.nextQuoteNumber = Math.max(
    1,
    Math.floor(num(formData.get("nextQuoteNumber"), s.nextQuoteNumber))
  );
  s.nextInvoiceNumber = Math.max(
    1,
    Math.floor(num(formData.get("nextInvoiceNumber"), s.nextInvoiceNumber))
  );
  s.paymentTermsDays = clamp(
    Math.floor(num(formData.get("paymentTermsDays"), 14)),
    0,
    365
  );
  s.defaultNotes = str(formData, "defaultNotes").slice(0, 1000);
  s.defaultTerms = str(formData, "defaultTerms").slice(0, 2000);

  await updateWorkspaceSettings(workspace.id, s.businessName, s);
  touch();
  redirect("/settings?saved=1");
}
