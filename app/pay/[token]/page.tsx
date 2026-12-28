import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/PublicShell";
import {
  isStripeConfigured,
  syncInvoiceCheckoutSession,
} from "@/lib/billing";
import {
  calcTotals,
  daysFromToday,
  dueLabel,
  effectiveInvoiceStatus,
  formatDate,
  formatMoney,
  formatQty,
  plural,
  round2,
  todayISO,
} from "@/lib/calc";
import { getPublicInvoice } from "@/lib/db";

export const metadata: Metadata = {
  title: "Invoice",
  robots: { index: false, follow: false },
};

/** Public page for a client to read and pay one invoice. */
export default async function PayInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{
    paid?: string;
    canceled?: string;
    error?: string;
    session_id?: string;
  }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const found = await getPublicInvoice(token);
  if (!found) notFound();

  let record = found;
  // If the payer is back from Stripe before the webhook arrives, confirm the
  // payment here. The webhook still marks the invoice paid in every case.
  if (
    sp.paid === "1" &&
    sp.session_id &&
    record.invoice.status !== "paid"
  ) {
    const confirmed = await syncInvoiceCheckoutSession(
      sp.session_id,
      record.invoice.workspaceId,
      record.invoice.id
    );
    if (confirmed) record = (await getPublicInvoice(token)) ?? record;
  }

  const { invoice, settings, client } = record;
  const today = todayISO();
  const status = effectiveInvoiceStatus(invoice, today);
  const totals = calcTotals(invoice.items, invoice.taxRate);
  const totalText = formatMoney(totals.total, settings.currency);
  const overdueDays = Math.max(0, -daysFromToday(invoice.dueDate, today));
  const contactLines = [settings.address, settings.email, settings.phone]
    .filter((line) => line !== "")
    .join("\n");
  const canPay = isStripeConfigured() && totals.total > 0;
  const businessContact = settings.email
    ? `${settings.businessName} at ${settings.email}`
    : settings.businessName;

  return (
    <PublicShell hideAccountNav>
      <div className="pay-wrap">
        {sp.paid === "1" && invoice.status === "paid" ? (
          <div className="banner banner-success">
            Payment received. Thank you! This invoice is marked as paid.
          </div>
        ) : null}

        {sp.paid === "1" && invoice.status !== "paid" ? (
          <div className="banner banner-warn">
            Payment received. Stripe is still confirming it. Refresh this page
            in a moment to see the invoice as paid.
          </div>
        ) : null}

        {sp.canceled === "1" ? (
          <div className="banner banner-warn">
            Payment was canceled. No money was taken.
          </div>
        ) : null}

        {sp.error === "pay" ? (
          <div className="banner banner-error">
            Online payment could not be started. Try again in a moment.
          </div>
        ) : null}

        <article className="doc-paper">
          <div className="doc-top">
            <div>
              <div className="doc-biz">{settings.businessName}</div>
              <div className="doc-addr">{contactLines}</div>
            </div>
            <div className="doc-meta">
              <div className="doc-kind">Invoice</div>
              <div className="doc-meta-list">
                <span>
                  Invoice no. <strong>{invoice.number}</strong>
                </span>
                <span>
                  Issue date <strong>{formatDate(invoice.issueDate)}</strong>
                </span>
                <span>
                  Due date <strong>{formatDate(invoice.dueDate)}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="doc-parties">
            <div className="doc-party">
              <h3>Bill to</h3>
              <div className="doc-party-name">{client?.name ?? "Client"}</div>
              {client?.company ? (
                <div className="doc-party-detail">{client.company}</div>
              ) : null}
              {client?.address ? (
                <div className="doc-party-detail">{client.address}</div>
              ) : null}
            </div>
          </div>

          <table className="doc-table">
            <thead>
              <tr>
                <th>Description</th>
                <th className="num">Qty</th>
                <th className="num">Rate</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.description}</td>
                  <td className="num">{formatQty(item.quantity)}</td>
                  <td className="num">
                    {formatMoney(item.rate, settings.currency)}
                  </td>
                  <td className="num">
                    {formatMoney(
                      round2(item.quantity * item.rate),
                      settings.currency
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="doc-totals">
            <div className="row">
              <span>Subtotal</span>
              <span>{formatMoney(totals.subtotal, settings.currency)}</span>
            </div>
            {totals.tax > 0 ? (
              <div className="row">
                <span>Tax ({invoice.taxRate}%)</span>
                <span>{formatMoney(totals.tax, settings.currency)}</span>
              </div>
            ) : null}
            <div className="row grand">
              <span>Total</span>
              <span>{totalText}</span>
            </div>
          </div>

          {status === "sent" || status === "overdue" ? (
            <>
              <div className="doc-paybox paybox-due">
                <div>
                  <div className="paybox-label">Amount due</div>
                  <div className="paybox-amount">{totalText}</div>
                </div>
                <div className="paybox-note">
                  {status === "overdue"
                    ? `Due ${formatDate(invoice.dueDate)} · ${plural(
                        overdueDays,
                        "day"
                      )} overdue`
                    : dueLabel(invoice.dueDate, today)}
                </div>
              </div>
              {canPay ? (
                <form
                  action={`/api/pay/${token}`}
                  method="post"
                  className="pay-action"
                >
                  <button type="submit" className="btn btn-primary">
                    Pay {totalText} now
                  </button>
                </form>
              ) : (
                <p className="pay-help">
                  Online payment is not available for this invoice. Please
                  contact {businessContact} to pay.
                </p>
              )}
            </>
          ) : null}

          {invoice.status === "paid" ? (
            <div className="doc-paybox paybox-paid">
              {invoice.stripePaymentIntentId
                ? "Paid online via Stripe"
                : "Paid in full"}{" "}
              on {formatDate(invoice.paidAt)}. Thank you!
            </div>
          ) : null}

          {invoice.notes || invoice.terms ? (
            <div className="doc-notes">
              {invoice.notes ? (
                <div>
                  <h3>Notes</h3>
                  <p>{invoice.notes}</p>
                </div>
              ) : null}
              {invoice.terms ? (
                <div>
                  <h3>Payment terms</h3>
                  <p>{invoice.terms}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </article>

        <p className="pay-foot">
          Questions about this invoice? Contact {businessContact}.
        </p>
      </div>
    </PublicShell>
  );
}
