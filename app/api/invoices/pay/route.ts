import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { createInvoiceCheckoutSession, getOrigin } from "@/lib/billing";
import { getClient, getInvoice } from "@/lib/db";

/** Starts a Stripe Checkout payment for a sent invoice (signed-in owner). */
export async function POST(request: Request) {
  const origin = await getOrigin();
  const auth = await getAuth();
  if (!auth) return NextResponse.redirect(new URL("/signin", origin), 303);

  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const invoice = id ? await getInvoice(auth.workspace.id, id) : null;
  if (!invoice) {
    return NextResponse.redirect(new URL("/invoices", origin), 303);
  }

  const back = new URL(`/invoices/${invoice.id}`, origin);
  const fail = () => {
    back.searchParams.set("error", "pay");
    return NextResponse.redirect(back, 303);
  };

  // Only a sent invoice (including one shown as overdue) can be paid online.
  if (invoice.status !== "sent") return NextResponse.redirect(back, 303);

  const client = await getClient(auth.workspace.id, invoice.clientId);
  const settings = auth.workspace.settings;
  const url = await createInvoiceCheckoutSession({
    workspaceId: auth.workspace.id,
    invoice,
    businessName: settings.businessName,
    currency: settings.currency,
    clientEmail: client?.email || undefined,
    successUrl: `${origin}/invoices/${invoice.id}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/invoices/${invoice.id}?canceled=1`,
  });
  if (url) return NextResponse.redirect(url, 303);

  return fail();
}
