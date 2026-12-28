import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PageHead } from "@/components/PageHead";
import { PrintButton } from "@/components/PrintButton";
import { RemindDialog } from "@/components/RemindDialog";
import { StatusPill } from "@/components/StatusPill";
import {
  deleteInvoice,
  emailInvoice,
  setInvoiceStatus,
} from "@/lib/actions";
import {
  calcTotals,
  daysFromToday,
  dueLabel,
  effectiveInvoiceStatus,
  formatDate,
  formatDateTime,
  formatMoney,
  formatQty,
  plural,
  round2,
  todayISO,
} from "@/lib/calc";
import { requireData } from "@/lib/auth";
import {
  getOrigin,
  isStripeConfigured,
  syncInvoiceCheckoutSession,
} from "@/lib/billing";
import { getInvoice } from "@/lib/db";
import { isEmailConfigured } from "@/lib/email";

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    created?: string;
    sent?: string;
    error?: string;
    paid?: string;
    canceled?: string;
    session_id?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await requireData();
  let invoice = db.invoices.find((i) => i.id === id);
  if (!invoice) notFound();

  // If the payer is back from Stripe before the webhook arrives, confirm the
  // payment here. The webhook still marks the invoice paid in every case.
  if (sp.paid === "1" && sp.session_id && invoice.status !== "paid") {
    const confirmed = await syncInvoiceCheckoutSession(
      sp.session_id,
      db.workspace.id,
      invoice.id
    );
    if (confirmed) {
      invoice = (await getInvoice(db.workspace.id, id)) ?? invoice;
    }
  }

  const today = todayISO();
  const s = db.settings;
  const client = db.clients.find((c) => c.id === invoice.clientId);
  const status = effectiveInvoiceStatus(invoice, today);
  const totals = calcTotals(invoice.items, invoice.taxRate);
  const overdueDays = Math.max(
    0,
    -daysFromToday(invoice.dueDate, today)
  );
  const quote = invoice.quoteId
    ? db.quotes.find((q) => q.id === invoice.quoteId) ?? null
    : null;
  const contactLines = [s.address, s.email, s.phone]
    .filter((line) => line !== "")
    .join("\n");
  const totalText = formatMoney(totals.total, s.currency);
  const mailReady = isEmailConfigured();
  const canEmail = Boolean(client?.email) && mailReady;
  const canPay = isStripeConfigured() && totals.total > 0;
  const payUrl =
    canPay && invoice.payToken
      ? `${await getOrigin()}/pay/${invoice.payToken}`
      : "";

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href="/invoices">
          ← All invoices
        </Link>
      </div>

      <PageHead title={`Invoice ${invoice.number}`}>
        {invoice.status === "draft" ? (
          <>
            <Link
              className="btn btn-secondary"
              href={`/invoices/${invoice.id}/edit`}
            >
              Edit
            </Link>
            {canEmail ? (
              <form action={emailInvoice}>
                <input type="hidden" name="id" value={invoice.id} />
                <button type="submit" className="btn btn-primary">
                  Send by email
                </button>
              </form>
            ) : null}
            <form action={setInvoiceStatus}>
              <input type="hidden" name="id" value={invoice.id} />
              <input type="hidden" name="status" value="sent" />
              <button
                type="submit"
                className={`btn ${canEmail ? "btn-secondary" : "btn-primary"}`}
              >
                Mark as sent
              </button>
            </form>
          </>
        ) : null}

        {status === "sent" || status === "overdue" ? (
          <>
            {canPay ? (
              <form action="/api/invoices/pay" method="post">
                <input type="hidden" name="id" value={invoice.id} />
                <button type="submit" className="btn btn-primary">
                  Pay now
                </button>
              </form>
            ) : null}
            {canEmail ? (
              <form action={emailInvoice}>
                <input type="hidden" name="id" value={invoice.id} />
                <button type="submit" className="btn btn-secondary">
                  Send by email
                </button>
              </form>
            ) : null}
            <RemindDialog
              invoiceId={invoice.id}
              clientId={invoice.clientId}
              number={invoice.number}
              clientName={client?.name ?? "there"}
              clientEmail={client?.email ?? ""}
              businessName={s.businessName}
              amount={totalText}
              dueDate={formatDate(invoice.dueDate)}
              daysOverdue={status === "overdue" ? overdueDays : null}
              mailConfigured={mailReady}
              payUrl={payUrl}
            />
            <form action={setInvoiceStatus}>
              <input type="hidden" name="id" value={invoice.id} />
              <input type="hidden" name="status" value="paid" />
              <button
                type="submit"
                className={`btn ${canPay ? "btn-secondary" : "btn-primary"}`}
              >
                Mark as paid
              </button>
            </form>
          </>
        ) : null}

        {invoice.status === "paid" ? (
          <form action={setInvoiceStatus}>
            <input type="hidden" name="id" value={invoice.id} />
            <input type="hidden" name="status" value="sent" />
            <button type="submit" className="btn btn-secondary">
              Mark as unpaid
            </button>
          </form>
        ) : null}

        <PrintButton />
      </PageHead>

      {sp.created === "1" && invoice.status === "draft" ? (
        <div className="banner banner-success no-print">
          Invoice {invoice.number} was created from{" "}
          {quote ? `quote ${quote.number}` : "a quote"}. Check it, then mark it
          as sent.
        </div>
      ) : null}

      {sp.sent === "email" ? (
        <div className="banner banner-success no-print">
          Invoice {invoice.number} was emailed to{" "}
          {client?.email ?? "the client"}.
        </div>
      ) : null}

      {sp.error === "email" ? (
        <div className="banner banner-error no-print">
          This client has no email address yet.{" "}
          <Link href={`/clients/${invoice.clientId}`}>Add an email</Link> to
          send the invoice.
        </div>
      ) : null}

      {sp.error === "mail" ? (
        <div className="banner banner-error no-print">
          The email could not be sent. Check the email settings, then try
          again.
        </div>
      ) : null}

      {sp.paid === "1" && invoice.status === "paid" ? (
        <div className="banner banner-success no-print">
          Payment received. Invoice {invoice.number} is marked as paid.
        </div>
      ) : null}

      {sp.paid === "1" && invoice.status !== "paid" ? (
        <div className="banner banner-warn no-print">
          Payment received. Stripe is still confirming it. Refresh this page
          in a moment to see the invoice as paid.
        </div>
      ) : null}

      {sp.canceled === "1" ? (
        <div className="banner banner-warn no-print">
          Payment was canceled. No money was taken.
        </div>
      ) : null}

      {sp.error === "pay" ? (
        <div className="banner banner-error no-print">
          Online payment could not be started. Try again, or check the Stripe
          settings.
        </div>
      ) : null}

      <div className="meta-row no-print">
        <StatusPill status={status} />
        <span className="meta-text">
          Issued <strong>{formatDate(invoice.issueDate)}</strong>
        </span>
        <span className="meta-dot">•</span>
        <span className="meta-text">
          Due <strong>{formatDate(invoice.dueDate)}</strong>
        </span>
        {status === "overdue" ? (
          <>
            <span className="meta-dot">•</span>
            <span className="meta-text">
              <span className="danger">
                {plural(overdueDays, "day")} overdue
              </span>
            </span>
          </>
        ) : status === "sent" ? (
          <>
            <span className="meta-dot">•</span>
            <span className="meta-text">{dueLabel(invoice.dueDate, today)}</span>
          </>
        ) : null}
        {invoice.lastReminderAt ? (
          <>
            <span className="meta-dot">•</span>
            <span className="meta-text">
              Last reminder{" "}
              <strong>{formatDateTime(invoice.lastReminderAt)}</strong>
            </span>
          </>
        ) : null}
        {quote ? (
          <>
            <span className="meta-dot">•</span>
            <span className="meta-text">
              From quote{" "}
              <Link
                className="section-link"
                href={`/quotes/${quote.id}`}
              >
                {quote.number}
              </Link>
            </span>
          </>
        ) : null}
      </div>

      <article className="doc-paper">
        <div className="doc-top">
          <div>
            <div className="doc-biz">{s.businessName}</div>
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
            <div className="doc-party-name">
              {client?.name ?? "Client removed"}
            </div>
            {client?.company ? (
              <div className="doc-party-detail">{client.company}</div>
            ) : null}
            {client?.address ? (
              <div className="doc-party-detail">{client.address}</div>
            ) : null}
            {client?.email ? (
              <div className="doc-party-detail">{client.email}</div>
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
                <td className="num">{formatMoney(item.rate, s.currency)}</td>
                <td className="num">
                  {formatMoney(
                    round2(item.quantity * item.rate),
                    s.currency
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="doc-totals">
          <div className="row">
            <span>Subtotal</span>
            <span>{formatMoney(totals.subtotal, s.currency)}</span>
          </div>
          {totals.tax > 0 ? (
            <div className="row">
              <span>Tax ({invoice.taxRate}%)</span>
              <span>{formatMoney(totals.tax, s.currency)}</span>
            </div>
          ) : null}
          <div className="row grand">
            <span>Total</span>
            <span>{totalText}</span>
          </div>
        </div>

        {status === "sent" || status === "overdue" ? (
          <div className="doc-paybox paybox-due">
            <div>
              <div className="paybox-label">Amount due</div>
              <div className="paybox-amount">{totalText}</div>
            </div>
            <div className="paybox-note">
              {status === "overdue"
                ? `Due ${formatDate(invoice.dueDate)} · ${plural(overdueDays, "day")} overdue`
                : dueLabel(invoice.dueDate, today)}
            </div>
          </div>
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

      {invoice.status === "draft" ? (
        <form action={deleteInvoice} className="delete-row no-print">
          <input type="hidden" name="id" value={invoice.id} />
          <ConfirmSubmit
            className="btn btn-danger btn-sm"
            message="Delete this draft invoice? This cannot be undone."
          >
            Delete draft
          </ConfirmSubmit>
        </form>
      ) : null}
    </>
  );
}
