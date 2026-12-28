import Stripe from "stripe";
import { headers } from "next/headers";
import { calcTotals, round2 } from "./calc";
import {
  getPlan,
  getPlanByStripePrice,
  getUsage,
  markInvoicePaidByStripe,
  updateWorkspaceBilling,
  type BillingPatch,
  type Invoice,
  type Plan,
  type Workspace,
} from "./db";

let stripeClient: Stripe | null = null;

/** Returns the Stripe client, or null when STRIPE_SECRET_KEY is not set. */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!stripeClient) stripeClient = new Stripe(key);
  return stripeClient;
}

export function getWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

/** True when Stripe keys are present, so online payments can start. */
export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Public address of the app, used for Stripe return links. */
export async function getOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000")
    .split(",")[0]
    .trim();
  const proto = (h.get("x-forwarded-proto") ?? "http").split(",")[0].trim();
  return `${proto}://${host}`;
}

/** Stripe moved the period end to the subscription items in newer API versions. */
export function subscriptionPeriodEnd(sub: Stripe.Subscription): string | null {
  const raw = sub as unknown as {
    current_period_end?: number;
    items?: { data?: { current_period_end?: number }[] };
  };
  const ts = raw.items?.data?.[0]?.current_period_end ?? raw.current_period_end;
  return typeof ts === "number" ? new Date(ts * 1000).toISOString() : null;
}

function customerIdOf(sub: Stripe.Subscription): string | null {
  const c = sub.customer;
  return typeof c === "string" ? c : c?.id ?? null;
}

/** Copy a Stripe subscription into the workspace row. */
export async function applySubscription(
  workspaceId: string,
  sub: Stripe.Subscription
): Promise<Workspace | null> {
  const customerId = customerIdOf(sub);

  if (sub.status === "canceled" || sub.status === "incomplete_expired") {
    return updateWorkspaceBilling(workspaceId, starterPatch(customerId));
  }

  const priceId = sub.items?.data?.[0]?.price?.id;
  const plan = priceId ? await getPlanByStripePrice(priceId) : null;

  return updateWorkspaceBilling(workspaceId, {
    planId: plan?.slug ?? "starter",
    subscriptionStatus:
      sub.status === "active" || sub.status === "trialing"
        ? "active"
        : "past_due",
    stripeCustomerId: customerId,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: subscriptionPeriodEnd(sub),
    cancelAtPeriodEnd: sub.cancel_at_period_end === true,
  });
}

/**
 * Confirm a Checkout Session after the customer comes back from Stripe.
 * Only the workspace that started the session can apply it.
 */
export async function syncCheckoutSession(
  sessionId: string,
  workspaceId: string
): Promise<boolean> {
  const stripe = getStripe();
  if (!stripe || !sessionId.startsWith("cs_")) return false;

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["subscription"],
  });
  const owner = session.client_reference_id ?? session.metadata?.workspaceId;
  if (owner !== workspaceId) return false;
  if (session.mode !== "subscription") return false;

  const sub = session.subscription;
  if (!sub || typeof sub === "string") return false;

  await applySubscription(workspaceId, sub);
  return true;
}

/** Fields of a workspace that is on the free Starter plan. */
function starterPatch(customerId: string | null): BillingPatch {
  return {
    planId: "starter",
    subscriptionStatus: "active",
    stripeCustomerId: customerId,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  };
}

/** Reset a workspace to Starter and keep its Stripe customer id. */
async function downgradeToStarter(
  workspace: Workspace,
  customerId?: string | null
): Promise<Workspace> {
  const updated = await updateWorkspaceBilling(
    workspace.id,
    starterPatch(customerId ?? workspace.stripeCustomerId)
  );
  return updated ?? workspace;
}

// When Stripe cannot be asked, a plan that ended more than this long ago is dropped anyway.
const CHECK_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Bring a workspace back to Starter when its paid month has ended.
 * This runs on every request that loads the signed-in workspace, so it does not
 * depend on Stripe webhooks. When the stored period end has passed, the live
 * subscription is checked: a live subscription keeps the paid plan (with the
 * latest dates). A canceled, unpaid or missing subscription returns to Starter.
 */
export async function reconcileWorkspacePlan(
  workspace: Workspace
): Promise<Workspace> {
  const subId = workspace.stripeSubscriptionId;
  if (workspace.planId === "starter" && !subId) return workspace;

  // A paid plan needs a Stripe subscription. Without one it is stale.
  if (!subId) return downgradeToStarter(workspace);

  const periodEnd = workspace.currentPeriodEnd
    ? Date.parse(workspace.currentPeriodEnd)
    : NaN;
  // The paid month is still running.
  if (Number.isFinite(periodEnd) && periodEnd > Date.now()) return workspace;

  const stripe = getStripe();
  if (!stripe) return downgradeToStarter(workspace);

  let sub: Stripe.Subscription;
  try {
    sub = await stripe.subscriptions.retrieve(subId);
  } catch (err) {
    console.error("Stripe plan check error:", (err as Error).message);
    // The subscription no longer exists in Stripe, or Stripe could not be asked
    // for a long time after the month ended: drop the plan.
    if (
      (err as { code?: string } | null)?.code === "resource_missing" ||
      Date.now() - periodEnd > CHECK_GRACE_MS
    ) {
      return downgradeToStarter(workspace);
    }
    // Stripe could not be reached: keep the plan and try again on the next request.
    return workspace;
  }

  // A live subscription keeps the paid plan and gets its latest dates.
  // past_due is included while Stripe still retries the renewal payment.
  if (
    sub.status === "active" ||
    sub.status === "trialing" ||
    sub.status === "past_due"
  ) {
    const updated = (await applySubscription(workspace.id, sub)) ?? workspace;
    // A price that is not a paid plan cannot keep the workspace paid.
    if (updated.planId !== "starter") return updated;
    return downgradeToStarter(updated, customerIdOf(sub));
  }

  // Canceled, unpaid, incomplete and other states mean the month is not paid.
  return downgradeToStarter(workspace, customerIdOf(sub));
}

/* ----------------------------- Invoice payments ----------------------------- */

/** Starts a Stripe Checkout payment for an invoice and returns its URL. */
export async function createInvoiceCheckoutSession(input: {
  workspaceId: string;
  invoice: Invoice;
  businessName: string;
  currency: string;
  clientEmail?: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const { total } = calcTotals(input.invoice.items, input.invoice.taxRate);
  const amount = Math.round(round2(total) * 100);
  if (amount <= 0) return null;

  const metadata = {
    workspaceId: input.workspaceId,
    invoiceId: input.invoice.id,
  };
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: input.currency.toLowerCase(),
            product_data: {
              name: `Invoice ${input.invoice.number} — ${input.businessName}`,
            },
            unit_amount: amount,
          },
          quantity: 1,
        },
      ],
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      ...(input.clientEmail ? { customer_email: input.clientEmail } : {}),
      metadata,
      payment_intent_data: { metadata },
    });
    return session.url ?? null;
  } catch (err) {
    console.error("Stripe invoice checkout error:", (err as Error).message);
    return null;
  }
}

/**
 * Marks an invoice paid for a finished Checkout Session in payment mode.
 * Ignored for other session types, unpaid sessions and invoices already paid.
 */
export async function applyInvoicePayment(
  session: Stripe.Checkout.Session
): Promise<boolean> {
  if (session.mode !== "payment" || session.payment_status !== "paid") {
    return false;
  }
  const invoiceId = session.metadata?.invoiceId;
  const workspaceId = session.metadata?.workspaceId;
  if (!invoiceId || !workspaceId) return false;

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;
  const created = session.created ?? Math.floor(Date.now() / 1000);
  const paidAt = new Date(created * 1000).toISOString().slice(0, 10);
  return markInvoicePaidByStripe(
    workspaceId,
    invoiceId,
    paymentIntentId,
    paidAt
  );
}

/**
 * Confirm an invoice payment after the payer comes back from Stripe.
 * Only the workspace and invoice that started the session can apply it.
 */
export async function syncInvoiceCheckoutSession(
  sessionId: string,
  workspaceId: string,
  invoiceId: string
): Promise<boolean> {
  const stripe = getStripe();
  if (!stripe || !sessionId.startsWith("cs_")) return false;

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    console.error(
      "Stripe invoice session check error:",
      (err as Error).message
    );
    return false;
  }
  if (
    session.metadata?.workspaceId !== workspaceId ||
    session.metadata?.invoiceId !== invoiceId ||
    session.status !== "complete"
  ) {
    return false;
  }
  return applyInvoicePayment(session);
}

/* ---------------------------------- Limits ---------------------------------- */

export interface PlanWithUsage {
  plan: Plan;
  usage: { clients: number; documents: number };
}

export async function getPlanWithUsage(
  workspace: Workspace
): Promise<PlanWithUsage> {
  const plan =
    (await getPlan(workspace.planId)) ?? (await getPlan("starter"));
  if (!plan) throw new Error("Plans are not set up. Run npm run db:setup.");
  const usage = await getUsage(workspace.id);
  return { plan, usage };
}

export function clientLimitReached(plan: Plan, clients: number): boolean {
  return plan.clientLimit !== null && clients >= plan.clientLimit;
}

export function documentLimitReached(plan: Plan, documents: number): boolean {
  return plan.documentLimit !== null && documents >= plan.documentLimit;
}
