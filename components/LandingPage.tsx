import Link from "next/link";
import { formatMoney } from "@/lib/calc";
import type { Plan } from "@/lib/db";

/** Public home page for logged-out visitors. Prices come from the plans table. */
export function LandingPage({ plans }: { plans: Plan[] }) {
  const paidPlans = plans.filter((plan) => plan.priceCents > 0);
  const freePlan = plans.find((plan) => plan.priceCents === 0);

  return (
    <>
      <section className="landing-hero">
        <span className="landing-kicker">Quotes and invoices for service businesses</span>
        <h1 className="landing-title">
          Send the quote. Turn it into an invoice.{" "}
          <span className="landing-title-accent">Get paid.</span>
        </h1>
        <p className="landing-lead">
          QuoteDeck keeps your clients, quotes and invoices in one place. Write
          a quote, mark it accepted, turn it into an invoice in one click, and
          see at a glance what is still unpaid or overdue.
        </p>
        <div className="landing-actions">
          <Link className="btn btn-primary landing-btn" href="/signup">
            Create a free workspace
          </Link>
          <Link className="btn btn-secondary landing-btn" href="/signin">
            Sign in
          </Link>
        </div>
        {freePlan ? (
          <p className="landing-note">
            Free Starter plan: up to {freePlan.clientLimit} clients and{" "}
            {freePlan.documentLimit} quotes and invoices per month. No card
            needed.
          </p>
        ) : null}
      </section>

      <section className="landing-features" aria-label="What QuoteDeck does">
        <div className="card landing-feature">
          <span className="landing-feature-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <h2>Clients</h2>
          <p>
            Keep names, emails, phones and addresses in one list. Add a client
            once and use it on every quote and invoice.
          </p>
        </div>
        <div className="card landing-feature">
          <span className="landing-feature-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M16 13H8" />
              <path d="M16 17H8" />
              <path d="M10 9H8" />
            </svg>
          </span>
          <h2>Quotes</h2>
          <p>
            Add line items and tax. QuoteDeck works out the totals. When the
            client says yes, turn the quote into an invoice in one click.
          </p>
        </div>
        <div className="card landing-feature">
          <span className="landing-feature-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
            </svg>
          </span>
          <h2>Invoices</h2>
          <p>
            See what is unpaid and overdue at a glance. Send quotes, invoices
            and reminders by email, or print and save any document as a PDF.
          </p>
        </div>
      </section>

      <section className="landing-pricing" id="pricing">
        <h2 className="landing-h2">Simple monthly prices</h2>
        <p className="landing-pricing-sub">
          Billed monthly in US dollars and renew automatically. Cancel any
          time.
        </p>
        <div className="landing-plans">
          {paidPlans.map((plan) => (
            <div className="card plan-card landing-plan" key={plan.slug}>
              <div className="plan-head">
                <div className="plan-name">{plan.name}</div>
              </div>
              <div className="plan-price">
                {formatMoney(plan.priceCents / 100, "USD")}
                <span>per month</span>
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
                <Link className="btn btn-primary plan-btn" href="/signup">
                  Choose {plan.name}
                </Link>
              </div>
            </div>
          ))}
        </div>
        {freePlan ? (
          <p className="landing-note landing-plans-foot">
            Not ready to pay? Start on {freePlan.name} for free. Change or
            cancel a paid plan at any time from the Billing page.
          </p>
        ) : null}
      </section>
    </>
  );
}
