import { redirect } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PageHead } from "@/components/PageHead";
import { requireAuth } from "@/lib/auth";
import { getPlanWithUsage, getStripe, syncCheckoutSession } from "@/lib/billing";
import { formatDate, formatMoney } from "@/lib/calc";
import { listPlans } from "@/lib/db";

const ERRORS: Record<string, string> = {
  stripe:
    "Card payments are not set up yet. Add STRIPE_SECRET_KEY to the project secrets and run npm run billing:setup.",
  price:
    "This plan has no Stripe price yet. Run npm run billing:setup to create the monthly prices.",
  plan: "Pick a paid plan to continue.",
  active: "You already have a paid plan. Use Manage billing to change it.",
  portal:
    "The Stripe billing portal could not be opened. Check the customer portal settings in your Stripe dashboard.",
  checkout: "Checkout could not start. Please try again.",
  cancel: "The subscription could not be cancelled. Please try again.",
  nocustomer: "This workspace has no Stripe customer yet. Choose a plan first.",
  nosub: "This workspace has no active subscription.",
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    checkout?: string;
    session_id?: string;
    canceled?: string;
    error?: string;
  }>;
}) {
  const sp = await searchParams;
  const { workspace } = await requireAuth();

  // Back from Stripe Checkout: confirm the payment with Stripe, then clean the URL.
  if (sp.checkout === "success" && sp.session_id) {
    let synced = false;
    try {
      synced = await syncCheckoutSession(sp.session_id, workspace.id);
    } catch (err) {
      console.error("Checkout sync error:", (err as Error).message);
    }
    redirect(synced ? "/billing?checkout=success" : "/billing?checkout=pending");
  }

  const plans = await listPlans();
  const { plan: current, usage } = await getPlanWithUsage(workspace);
  const stripeReady = getStripe() !== null;
  const paid = current.priceCents > 0;
  const errorText = sp.error
    ? ERRORS[sp.error] ?? "Something went wrong. Please try again."
    : null;

  const usageRows = [
    {
      label: "Clients",
      used: usage.clients,
      limit: current.clientLimit,
    },
    {
      label: "Quotes and invoices this month",
      used: usage.documents,
      limit: current.documentLimit,
    },
  ];

  return (
    <>
      <PageHead
        title="Plans & billing"
        subtitle="Choose a monthly plan for your business. Change or cancel it at any time."
      />

      {sp.checkout === "success" ? (
        <div className="banner banner-success no-print">
          Payment received. Your new plan is active. Thank you!
        </div>
      ) : null}
      {sp.checkout === "pending" ? (
        <div className="banner banner-warn no-print">
          Checkout is complete, but the payment is still being confirmed.
          Refresh this page in a moment.
        </div>
      ) : null}
      {sp.canceled === "checkout" ? (
        <div className="banner banner-warn no-print">
          Checkout was cancelled. You were not charged.
        </div>
      ) : null}
      {sp.canceled === "sub" ? (
        <div className="banner banner-warn no-print">
          Your subscription is cancelled. Your plan stays active until the end
          of the paid month.
        </div>
      ) : null}
      {errorText ? (
        <div className="banner banner-error no-print">{errorText}</div>
      ) : null}

      <section className="card card-pad billing-card">
        <div className="billing-top">
          <div>
            <div className="billing-plan">Current plan: {current.name}</div>
            <div className="billing-meta">
              {paid
                ? `${formatMoney(current.priceCents / 100, "USD")} per month`
                : "Free"}
              {workspace.subscriptionStatus === "past_due"
                ? " · Payment failed"
                : ""}
              {workspace.currentPeriodEnd
                ? workspace.cancelAtPeriodEnd
                  ? ` · Cancels on ${formatDate(workspace.currentPeriodEnd)}`
                  : ` · Renews on ${formatDate(workspace.currentPeriodEnd)}`
                : ""}
            </div>
          </div>
          <div className="billing-actions">
            {workspace.stripeCustomerId ? (
              <form method="post" action="/api/billing/portal">
                <button type="submit" className="btn btn-secondary">
                  Manage billing
                </button>
              </form>
            ) : null}
            {workspace.stripeSubscriptionId &&
            !workspace.cancelAtPeriodEnd ? (
              <form method="post" action="/api/billing/cancel">
                <ConfirmSubmit
                  className="btn btn-secondary"
                  message="Cancel your subscription at the end of the current billing period?"
                >
                  Cancel subscription
                </ConfirmSubmit>
              </form>
            ) : null}
          </div>
        </div>

        {workspace.subscriptionStatus === "past_due" ? (
          <div className="banner banner-warn" style={{ marginTop: 14 }}>
            Your last payment failed. Update your payment method in Manage
            billing.
          </div>
        ) : null}

        <div className="usage-list">
          {usageRows.map((row) => {
            const pct =
              row.limit === null
                ? 0
                : Math.min(100, Math.round((row.used / row.limit) * 100));
            const full = row.limit !== null && row.used >= row.limit;
            return (
              <div className="usage-row" key={row.label}>
                <div className="usage-label">
                  {row.label}
                  <span>
                    {row.limit === null
                      ? `${row.used} used · unlimited`
                      : `${row.used} of ${row.limit} used`}
                  </span>
                </div>
                {row.limit === null ? null : (
                  <div className="usage-bar">
                    <div
                      className={`usage-fill${full ? " usage-full" : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="plan-grid">
        {plans.map((plan) => {
          const isCurrent = plan.slug === current.slug;
          const free = plan.priceCents === 0;
          const canSubscribe = !isCurrent && !free && !paid;
          const ready = stripeReady && Boolean(plan.stripePriceId);
          return (
            <div
              className={`plan-card${isCurrent ? " plan-current" : ""}`}
              key={plan.slug}
            >
              <div className="plan-head">
                <div className="plan-name">{plan.name}</div>
                {isCurrent ? (
                  <span className="plan-badge">Current plan</span>
                ) : null}
              </div>
              <div className="plan-price">
                {free ? "Free" : formatMoney(plan.priceCents / 100, "USD")}
                {free ? null : <span>per month</span>}
              </div>
              <ul className="plan-features">
                <li>
                  {plan.clientLimit === null
                    ? "Unlimited clients"
                    : `Up to ${plan.clientLimit} clients`}
                </li>
                <li>
                  {plan.documentLimit === null
                    ? "Unlimited quotes and invoices"
                    : `Up to ${plan.documentLimit} quotes and invoices per month`}
                </li>
              </ul>
              <div className="plan-action">
                {canSubscribe ? (
                  ready ? (
                    <form method="post" action="/api/billing/checkout">
                      <input type="hidden" name="plan" value={plan.slug} />
                      <button type="submit" className="btn btn-primary plan-btn">
                        Choose {plan.name}
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="submit"
                        className="btn btn-primary plan-btn"
                        disabled
                      >
                        Choose {plan.name}
                      </button>
                      <span className="plan-note">
                        {stripeReady
                          ? "Run npm run billing:setup to create the price."
                          : "Payments are not set up yet."}
                      </span>
                    </>
                  )
                ) : !isCurrent && free ? (
                  <span className="plan-note">
                    Cancel your paid plan to move to {plan.name}.
                  </span>
                ) : !isCurrent && paid ? (
                  <span className="plan-note">
                    Change plans with Manage billing.
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <p className="plan-note" style={{ marginTop: 14 }}>
        Paid plans are billed monthly in US dollars and renew automatically.
        Cancel any time.
      </p>
    </>
  );
}
