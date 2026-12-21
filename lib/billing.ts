import Stripe from "stripe";
import { headers } from "next/headers";
import {
  getPlan,
  getPlanByStripePrice,
  getUsage,
  updateWorkspaceBilling,
  type BillingPatch,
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
