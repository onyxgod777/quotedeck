import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getOrigin, getStripe } from "@/lib/billing";
import { calcTotals, round2 } from "@/lib/calc";
import { getClient, getInvoice } from "@/lib/db";

/** Starts a Stripe Checkout payment for a sent invoice. */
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

  const { total } = calcTotals(invoice.items, invoice.taxRate);
  const amount = Math.round(round2(total) * 100);
  if (amount <= 0) return fail();

  const stripe = getStripe();
  if (!stripe) return fail();

  const client = await getClient(auth.workspace.id, invoice.clientId);
  const settings = auth.workspace.settings;

  try {
    const metadata = {
      workspaceId: auth.workspace.id,
      invoiceId: invoice.id,
    };
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: settings.currency.toLowerCase(),
            product_data: {
              name: `Invoice ${invoice.number} — ${settings.businessName}`,
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/invoices/${invoice.id}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/invoices/${invoice.id}?canceled=1`,
      ...(client?.email ? { customer_email: client.email } : {}),
      metadata,
      payment_intent_data: { metadata },
    });
    if (session.url) return NextResponse.redirect(session.url, 303);
  } catch (err) {
    console.error("Stripe invoice checkout error:", (err as Error).message);
  }

  return fail();
}
