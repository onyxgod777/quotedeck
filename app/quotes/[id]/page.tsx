import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PageHead } from "@/components/PageHead";
import { PrintButton } from "@/components/PrintButton";
import { StatusPill } from "@/components/StatusPill";
import {
  convertQuoteToInvoice,
  deleteQuote,
  emailQuote,
  setQuoteStatus,
} from "@/lib/actions";
import {
  calcTotals,
  effectiveQuoteStatus,
  expiryLabel,
  formatDate,
  formatMoney,
  formatQty,
  round2,
  todayISO,
} from "@/lib/calc";
import { requireData } from "@/lib/auth";
import { isEmailConfigured } from "@/lib/email";

export default async function QuoteDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await requireData();
  const quote = db.quotes.find((q) => q.id === id);
  if (!quote) notFound();

  const today = todayISO();
  const s = db.settings;
  const client = db.clients.find((c) => c.id === quote.clientId);
  const status = effectiveQuoteStatus(quote, today);
  const totals = calcTotals(quote.items, quote.taxRate);
  const invoice = quote.invoiceId
    ? db.invoices.find((i) => i.id === quote.invoiceId) ?? null
    : null;
  const canEdit = status === "draft" || status === "sent";
  const canDelete =
    !invoice && (status === "draft" || status === "declined");
  const canEmail = Boolean(client?.email) && isEmailConfigured();
  const contactLines = [s.address, s.email, s.phone]
    .filter((line) => line !== "")
    .join("\n");

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href="/quotes">
          ← All quotes
        </Link>
      </div>

      <PageHead title={`Quote ${quote.number}`}>
        {canEmail &&
        (status === "draft" || status === "sent" || status === "expired") ? (
          <form action={emailQuote}>
            <input type="hidden" name="id" value={quote.id} />
            <button
              type="submit"
              className={`btn ${
                status === "draft" ? "btn-primary" : "btn-secondary"
              }`}
            >
              Send by email
            </button>
          </form>
        ) : null}

        {status === "draft" ? (
          <form action={setQuoteStatus}>
            <input type="hidden" name="id" value={quote.id} />
            <input type="hidden" name="status" value="sent" />
            <button
              type="submit"
              className={`btn ${canEmail ? "btn-secondary" : "btn-primary"}`}
            >
              Mark as sent
            </button>
          </form>
        ) : null}

        {status === "sent" || status === "expired" ? (
          <>
            <form action={setQuoteStatus}>
              <input type="hidden" name="id" value={quote.id} />
              <input type="hidden" name="status" value="declined" />
              <button type="submit" className="btn btn-secondary">
                Mark as declined
              </button>
            </form>
            <form action={setQuoteStatus}>
              <input type="hidden" name="id" value={quote.id} />
              <input type="hidden" name="status" value="accepted" />
              <button type="submit" className="btn btn-primary">
                Mark as accepted
              </button>
            </form>
          </>
        ) : null}

        {status === "declined" ? (
          <form action={setQuoteStatus}>
            <input type="hidden" name="id" value={quote.id} />
            <input type="hidden" name="status" value="draft" />
            <button type="submit" className="btn btn-secondary">
              Reopen as draft
            </button>
          </form>
        ) : null}

        {status === "accepted" && !invoice ? (
          <form action={convertQuoteToInvoice}>
            <input type="hidden" name="id" value={quote.id} />
            <button type="submit" className="btn btn-primary">
              Convert to invoice
            </button>
          </form>
        ) : null}

        {invoice ? (
          <Link className="btn btn-primary" href={`/invoices/${invoice.id}`}>
            View invoice {invoice.number}
          </Link>
        ) : null}

        {canEdit ? (
          <Link className="btn btn-secondary" href={`/quotes/${quote.id}/edit`}>
            Edit
          </Link>
        ) : null}

        <PrintButton />
      </PageHead>

      {sp.sent === "email" ? (
        <div className="banner banner-success no-print">
          Quote {quote.number} was emailed to {client?.email ?? "the client"}.
        </div>
      ) : null}

      {sp.error === "email" ? (
        <div className="banner banner-error no-print">
          This client has no email address yet.{" "}
          <Link href={`/clients/${quote.clientId}`}>Add an email</Link> to send
          the quote.
        </div>
      ) : null}

      {sp.error === "mail" ? (
        <div className="banner banner-error no-print">
          The email could not be sent. Check the email settings, then try
          again.
        </div>
      ) : null}

      {sp.error === "limit" ? (
        <div className="banner banner-error no-print">
          You reached the quote and invoice limit of your plan for this month.{" "}
          <Link href="/billing">See plans</Link> to turn this quote into an
          invoice.
        </div>
      ) : null}

      <div className="meta-row no-print">
        <StatusPill status={status} />
        <span className="meta-text">
          Issued <strong>{formatDate(quote.issueDate)}</strong>
        </span>
        <span className="meta-dot">•</span>
        <span className="meta-text">
          Valid until <strong>{formatDate(quote.expiryDate)}</strong>
        </span>
        <span className="meta-dot">•</span>
        <span className="meta-text">
          {status === "expired" ? (
            <span className="danger">
              {expiryLabel(quote.expiryDate, today)}
            </span>
          ) : (
            expiryLabel(quote.expiryDate, today)
          )}
        </span>
      </div>

      <article className="doc-paper">
        <div className="doc-top">
          <div>
            <div className="doc-biz">{s.businessName}</div>
            <div className="doc-addr">{contactLines}</div>
          </div>
          <div className="doc-meta">
            <div className="doc-kind">Quote</div>
            <div className="doc-meta-list">
              <span>
                Quote no. <strong>{quote.number}</strong>
              </span>
              <span>
                Issue date <strong>{formatDate(quote.issueDate)}</strong>
              </span>
              <span>
                Valid until <strong>{formatDate(quote.expiryDate)}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="doc-parties">
          <div className="doc-party">
            <h3>Prepared for</h3>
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
            {quote.items.map((item) => (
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
              <span>Tax ({quote.taxRate}%)</span>
              <span>{formatMoney(totals.tax, s.currency)}</span>
            </div>
          ) : null}
          <div className="row grand">
            <span>Total</span>
            <span>{formatMoney(totals.total, s.currency)}</span>
          </div>
        </div>

        {quote.notes || quote.terms ? (
          <div className="doc-notes">
            {quote.notes ? (
              <div>
                <h3>Notes</h3>
                <p>{quote.notes}</p>
              </div>
            ) : null}
            {quote.terms ? (
              <div>
                <h3>Terms</h3>
                <p>{quote.terms}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </article>

      {canDelete ? (
        <form action={deleteQuote} className="delete-row no-print">
          <input type="hidden" name="id" value={quote.id} />
          <ConfirmSubmit
            className="btn btn-danger btn-sm"
            message="Delete this quote? This cannot be undone."
          >
            Delete quote
          </ConfirmSubmit>
        </form>
      ) : null}
    </>
  );
}
