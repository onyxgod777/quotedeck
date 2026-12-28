import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  applyInvoicePayment,
  applySubscription,
  getStripe,
  getWebhookSecret,
} from "@/lib/billing";
import {
  findWorkspaceByStripeCustomer,
  findWorkspaceByStripeSubscription,
} from "@/lib/db";

async function workspaceIdForSubscription(
  sub: Stripe.Subscription
): Promise<string | null> {
  if (sub.metadata?.workspaceId) return sub.metadata.workspaceId;
  const bySub = await findWorkspaceByStripeSubscription(sub.id);
  if (bySub) return bySub.id;
  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customerId) return null;
  const byCustomer = await findWorkspaceByStripeCustomer(customerId);
  return byCustomer?.id ?? null;
}

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = getWebhookSecret();
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !secret || !signature) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured." },
      { status: 503 }
    );
  }

  const raw = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret);
  } catch (err) {
    console.error("Stripe webhook signature error:", (err as Error).message);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        // A finished invoice payment marks that invoice paid.
        if (session.mode === "payment") {
          await applyInvoicePayment(session);
          break;
        }
        const workspaceId =
          session.client_reference_id ?? session.metadata?.workspaceId;
        const subRef = session.subscription;
        if (workspaceId && subRef && session.mode === "subscription") {
          const subId = typeof subRef === "string" ? subRef : subRef.id;
          const sub = await stripe.subscriptions.retrieve(subId);
          await applySubscription(workspaceId, sub);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const workspaceId = await workspaceIdForSubscription(sub);
        if (workspaceId) await applySubscription(workspaceId, sub);
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error("Stripe webhook error:", (err as Error).message);
    return NextResponse.json(
      { error: "Webhook handling failed." },
      { status: 500 }
    );
  }

  return NextResponse.json({ received: true });
}
