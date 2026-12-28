import {
  calcTotals,
  formatDate,
  formatMoney,
  formatQty,
  round2,
} from "./calc";
import type { Client, Invoice, LineItem, Quote, Settings } from "./db";
import { emailLayout, escapeHtml } from "./email";
import { SITE_NAME } from "./site";

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

function contactLines(settings: Settings): string[] {
  return [settings.address, settings.email, settings.phone].filter(
    (line) => line !== ""
  );
}

function itemsText(items: LineItem[], currency: string): string {
  return items
    .map(
      (item) =>
        `- ${item.description}: ${formatQty(item.quantity)} × ${formatMoney(
          item.rate,
          currency
        )} = ${formatMoney(round2(item.quantity * item.rate), currency)}`
    )
    .join("\n");
}

function itemsHtml(items: LineItem[], currency: string): string {
  const cell = "padding:8px 0;border-bottom:1px solid #e4e7ec";
  const num = `${cell};text-align:right;white-space:nowrap`;
  const th =
    "padding:6px 0;border-bottom:2px solid #101828;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#667085";
  const rows = items
    .map(
      (item) => `<tr>
        <td style="${cell}">${escapeHtml(item.description)}</td>
        <td style="${num}">${escapeHtml(formatQty(item.quantity))}</td>
        <td style="${num}">${escapeHtml(formatMoney(item.rate, currency))}</td>
        <td style="${num}">${escapeHtml(
          formatMoney(round2(item.quantity * item.rate), currency)
        )}</td>
      </tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;margin:14px 0">
    <thead>
      <tr>
        <th align="left" style="${th}">Description</th>
        <th align="right" style="${th}">Qty</th>
        <th align="right" style="${th}">Rate</th>
        <th align="right" style="${th}">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function totalsText(
  totals: { subtotal: number; tax: number; total: number },
  taxRate: number,
  currency: string
): string {
  const lines = [`Subtotal: ${formatMoney(totals.subtotal, currency)}`];
  if (totals.tax > 0) {
    lines.push(`Tax (${taxRate}%): ${formatMoney(totals.tax, currency)}`);
  }
  lines.push(`Total: ${formatMoney(totals.total, currency)}`);
  return lines.join("\n");
}

function totalsHtml(
  totals: { subtotal: number; tax: number; total: number },
  taxRate: number,
  currency: string
): string {
  const row = (label: string, value: string, strong = false) =>
    `<tr>
      <td style="padding:4px 0;color:${strong ? "#101828" : "#667085"};${
        strong ? "font-weight:700;font-size:16px" : ""
      }">${escapeHtml(label)}</td>
      <td align="right" style="padding:4px 0;color:${
        strong ? "#101828" : "#101828"
      };${strong ? "font-weight:700;font-size:16px" : "font-weight:600"}">${escapeHtml(
        value
      )}</td>
    </tr>`;
  const rows = [row("Subtotal", formatMoney(totals.subtotal, currency))];
  if (totals.tax > 0) {
    rows.push(row(`Tax (${taxRate}%)`, formatMoney(totals.tax, currency)));
  }
  rows.push(row("Total", formatMoney(totals.total, currency), true));
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;margin:10px 0 0">${rows.join(
    ""
  )}</table>`;
}

function textBlock(title: string, value: string): string {
  return `<p style="margin:14px 0 0;font-size:13px;color:#475467"><strong>${escapeHtml(
    title
  )}</strong><br />${escapeHtml(value).replace(/\n/g, "<br />")}</p>`;
}

/* ---------------------------------- Quote ---------------------------------- */

export function buildQuoteEmail(
  quote: Quote,
  client: Client,
  settings: Settings
): EmailContent {
  const currency = settings.currency;
  const totals = calcTotals(quote.items, quote.taxRate);
  const totalText = formatMoney(totals.total, currency);
  const contact = contactLines(settings);
  const subject = `Quote ${quote.number} from ${settings.businessName}`;
  const intro = `${settings.businessName} sent you quote ${quote.number} for ${totalText}.`;
  const closing = `To accept this quote, reply to this email or contact ${settings.businessName}.`;

  const lines = [
    `Hi ${client.name},`,
    "",
    intro,
    "",
    `Quote number: ${quote.number}`,
    `Issue date: ${formatDate(quote.issueDate)}`,
    `Valid until: ${formatDate(quote.expiryDate)}`,
    "",
    "Items:",
    itemsText(quote.items, currency),
    "",
    totalsText(totals, quote.taxRate, currency),
  ];
  if (quote.notes) lines.push("", `Notes:\n${quote.notes}`);
  if (quote.terms) lines.push("", `Terms:\n${quote.terms}`);
  lines.push("", closing);
  if (contact.length > 0) lines.push("", contact.join("\n"));

  const html = emailLayout(`<div style="background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:26px">
    <div style="font-size:13px;color:#667085">${escapeHtml(
      settings.businessName
    )}</div>
    <h1 style="margin:6px 0 16px;font-size:22px;color:#14213d">Quote ${escapeHtml(
      quote.number
    )}</h1>
    <p style="margin:0 0 10px">Hi ${escapeHtml(client.name)},</p>
    <p style="margin:0 0 10px">${escapeHtml(intro)}</p>
    <p style="margin:0;font-size:13px;color:#667085">Issue date ${escapeHtml(
      formatDate(quote.issueDate)
    )} · Valid until ${escapeHtml(formatDate(quote.expiryDate))}</p>
    ${itemsHtml(quote.items, currency)}
    ${totalsHtml(totals, quote.taxRate, currency)}
    ${quote.notes ? textBlock("Notes", quote.notes) : ""}
    ${quote.terms ? textBlock("Terms", quote.terms) : ""}
    <p style="margin:18px 0 0">${escapeHtml(closing)}</p>
    ${
      contact.length > 0
        ? `<p style="margin:16px 0 0;font-size:13px;color:#667085">${escapeHtml(
            contact.join("\n")
          ).replace(/\n/g, "<br />")}</p>`
        : ""
    }
  </div>`);

  return { subject, text: lines.join("\n"), html };
}

/* --------------------------------- Invoice --------------------------------- */

export function buildInvoiceEmail(
  invoice: Invoice,
  client: Client,
  settings: Settings,
  payUrl?: string
): EmailContent {
  const currency = settings.currency;
  const totals = calcTotals(invoice.items, invoice.taxRate);
  const totalText = formatMoney(totals.total, currency);
  const contact = contactLines(settings);
  const dueText = formatDate(invoice.dueDate);
  const payLink =
    payUrl && invoice.status !== "paid" && totals.total > 0 ? payUrl : "";
  const subject = `Invoice ${invoice.number} from ${settings.businessName} — ${totalText} due ${dueText}`;
  const intro = `${settings.businessName} sent you invoice ${invoice.number} for ${totalText}. Payment is due on ${dueText}.`;
  const closing = payLink
    ? `You can pay this invoice online with the button above. If you have a question, reply to this email or contact ${settings.businessName}.`
    : `If you have a question about this invoice, reply to this email or contact ${settings.businessName}.`;

  const lines = [
    `Hi ${client.name},`,
    "",
    intro,
    "",
    `Invoice number: ${invoice.number}`,
    `Issue date: ${formatDate(invoice.issueDate)}`,
    `Due date: ${dueText}`,
    `Amount due: ${totalText}`,
  ];
  if (invoice.status === "paid") {
    lines.push(`Paid on: ${formatDate(invoice.paidAt)}`);
  }
  lines.push(
    "",
    "Items:",
    itemsText(invoice.items, currency),
    "",
    totalsText(totals, invoice.taxRate, currency)
  );
  if (payLink) lines.push("", `Pay online: ${payLink}`);
  if (invoice.notes) lines.push("", `Notes:\n${invoice.notes}`);
  if (invoice.terms) lines.push("", `Payment terms:\n${invoice.terms}`);
  lines.push("", closing);
  if (contact.length > 0) lines.push("", contact.join("\n"));

  const html = emailLayout(`<div style="background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:26px">
    <div style="font-size:13px;color:#667085">${escapeHtml(
      settings.businessName
    )}</div>
    <h1 style="margin:6px 0 16px;font-size:22px;color:#14213d">Invoice ${escapeHtml(
      invoice.number
    )}</h1>
    <p style="margin:0 0 10px">Hi ${escapeHtml(client.name)},</p>
    <p style="margin:0 0 10px">${escapeHtml(intro)}</p>
    <p style="margin:0;font-size:13px;color:#667085">Issue date ${escapeHtml(
      formatDate(invoice.issueDate)
    )} · Due date ${escapeHtml(dueText)}${
    invoice.status === "paid"
      ? ` · Paid on ${escapeHtml(formatDate(invoice.paidAt))}`
      : ""
  }</p>
    ${itemsHtml(invoice.items, currency)}
    ${totalsHtml(totals, invoice.taxRate, currency)}
    ${
      payLink
        ? `<p style="margin:18px 0 0"><a href="${escapeHtml(
            payLink
          )}" style="display:inline-block;background:#14213d;color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:9px">Pay ${escapeHtml(
            totalText
          )} online</a></p>
    <p style="margin:8px 0 0;font-size:13px;color:#667085">Or copy this link into your browser:<br /><span style="word-break:break-all">${escapeHtml(
      payLink
    )}</span></p>`
        : ""
    }
    ${invoice.notes ? textBlock("Notes", invoice.notes) : ""}
    ${invoice.terms ? textBlock("Payment terms", invoice.terms) : ""}
    <p style="margin:18px 0 0">${escapeHtml(closing)}</p>
    ${
      contact.length > 0
        ? `<p style="margin:16px 0 0;font-size:13px;color:#667085">${escapeHtml(
            contact.join("\n")
          ).replace(/\n/g, "<br />")}</p>`
        : ""
    }
  </div>`);

  return { subject, text: lines.join("\n"), html };
}

/* ----------------------------- Password reset ----------------------------- */

export function buildPasswordResetEmail(input: {
  name: string;
  email: string;
  resetUrl: string;
}): EmailContent {
  const subject = `Reset your ${SITE_NAME} password`;
  const text = [
    `Hi ${input.name},`,
    "",
    `Someone asked to reset the password for your ${SITE_NAME} account (${input.email}).`,
    "",
    "Open this link to set a new password:",
    input.resetUrl,
    "",
    "This link works for 30 minutes. If you did not ask for this, ignore this email. Your password will not change.",
    "",
    SITE_NAME,
  ].join("\n");

  const html = emailLayout(`<div style="background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:26px">
    <div style="font-size:13px;color:#667085">${escapeHtml(SITE_NAME)}</div>
    <h1 style="margin:6px 0 16px;font-size:22px;color:#14213d">Reset your password</h1>
    <p style="margin:0 0 10px">Hi ${escapeHtml(input.name)},</p>
    <p style="margin:0 0 10px">Someone asked to reset the password for your ${escapeHtml(
      SITE_NAME
    )} account (${escapeHtml(input.email)}).</p>
    <p style="margin:18px 0">
      <a href="${escapeHtml(
        input.resetUrl
      )}" style="display:inline-block;background:#14213d;color:#ffffff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:9px">Set a new password</a>
    </p>
    <p style="margin:0 0 10px;font-size:13px;color:#667085">Or copy this link into your browser:<br /><span style="word-break:break-all">${escapeHtml(
      input.resetUrl
    )}</span></p>
    <p style="margin:0;font-size:13px;color:#667085">This link works for 30 minutes. If you did not ask for this, ignore this email. Your password will not change.</p>
  </div>`);

  return { subject, text, html };
}
