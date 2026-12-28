import { NextResponse } from "next/server";
import { createInvoiceCheckoutSession, getOrigin } from "@/lib/billing";
import { getPublicInvoice } from "@/lib/db";

/** Starts a Stripe Checkout payment from a public invoice pay link. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const origin = await getOrigin();
  const record = await getPublicInvoice(token);
  if (!record) {
    return NextResponse.redirect(new URL("/", origin), 303);
  }

  const back = new URL(`/pay/${token}`, origin);
  if (record.invoice.status !== "sent") {
    return NextResponse.redirect(back, 303);
  }

  const { invoice, settings, client } = record;
  const url = await createInvoiceCheckoutSession({
    workspaceId: invoice.workspaceId,
    invoice,
    businessName: settings.businessName,
    currency: settings.currency,
    clientEmail: client?.email || undefined,
    successUrl: `${origin}/pay/${token}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/pay/${token}?canceled=1`,
  });
  if (url) return NextResponse.redirect(url, 303);

  back.searchParams.set("error", "pay");
  return NextResponse.redirect(back, 303);
}
