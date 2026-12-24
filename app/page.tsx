import Link from "next/link";
import { LandingPage } from "@/components/LandingPage";
import { PageHead } from "@/components/PageHead";
import { PublicShell } from "@/components/PublicShell";
import { StatusPill } from "@/components/StatusPill";
import { getAuth, requireData } from "@/lib/auth";
import { listPlans } from "@/lib/db";
import {
  calcTotals,
  dueLabel,
  effectiveInvoiceStatus,
  effectiveQuoteStatus,
  expiryLabel,
  formatDate,
  formatMoney,
  plural,
  todayISO,
} from "@/lib/calc";

export default async function DashboardPage() {
  const auth = await getAuth();
  if (!auth) {
    const plans = await listPlans();
    return (
      <PublicShell>
        <LandingPage plans={plans} />
      </PublicShell>
    );
  }

  const db = await requireData();
  const today = todayISO();
  const s = db.settings;

  const clientName = (id: string) =>
    db.clients.find((c) => c.id === id)?.name ?? "Unknown client";

  const invoices = db.invoices.map((inv) => ({
    inv,
    totals: calcTotals(inv.items, inv.taxRate),
    status: effectiveInvoiceStatus(inv, today),
  }));
  const quotes = db.quotes.map((q) => ({
    q,
    totals: calcTotals(q.items, q.taxRate),
    status: effectiveQuoteStatus(q, today),
  }));

  const outstanding = invoices.filter(
    (x) => x.status === "sent" || x.status === "overdue"
  );
  const overdue = invoices
    .filter((x) => x.status === "overdue")
    .sort((a, b) => a.inv.dueDate.localeCompare(b.inv.dueDate));
  const month = today.slice(0, 7);
  const paidThisMonth = invoices.filter(
    (x) => x.inv.status === "paid" && (x.inv.paidAt ?? "").slice(0, 7) === month
  );
  const openQuotes = quotes
    .filter((x) => x.status === "sent")
    .sort((a, b) => a.q.expiryDate.localeCompare(b.q.expiryDate));

  const sum = (rows: { totals: { total: number } }[]) =>
    rows.reduce((acc, row) => acc + row.totals.total, 0);

  const recent = [
    ...quotes.map((x) => ({
      kind: "Quote",
      href: `/quotes/${x.q.id}`,
      number: x.q.number,
      client: clientName(x.q.clientId),
      status: x.status as string,
      total: x.totals.total,
      updatedAt: x.q.updatedAt,
      key: `q-${x.q.id}`,
    })),
    ...invoices.map((x) => ({
      kind: "Invoice",
      href: `/invoices/${x.inv.id}`,
      number: x.inv.number,
      client: clientName(x.inv.clientId),
      status: x.status as string,
      total: x.totals.total,
      updatedAt: x.inv.updatedAt,
      key: `i-${x.inv.id}`,
    })),
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const isEmpty = db.quotes.length === 0 && db.invoices.length === 0;

  return (
    <>
      <PageHead
        title="Dashboard"
        subtitle="What needs your attention today."
      >
        <Link className="btn btn-secondary" href="/invoices/new">
          New invoice
        </Link>
        <Link className="btn btn-primary" href="/quotes/new">
          New quote
        </Link>
      </PageHead>

      <div className="kpi-grid">
        <div className="kpi kpi-info">
          <div className="kpi-label">Outstanding</div>
          <div className="kpi-value">
            {formatMoney(sum(outstanding), s.currency)}
          </div>
          <div className="kpi-sub">
            {plural(outstanding.length, "unpaid invoice")}
          </div>
        </div>
        <div className={`kpi ${overdue.length > 0 ? "kpi-danger" : "kpi-ok"}`}>
          <div className="kpi-label">Overdue</div>
          <div className="kpi-value">
            {formatMoney(sum(overdue), s.currency)}
          </div>
          <div className="kpi-sub">
            {overdue.length > 0
              ? `${plural(overdue.length, "invoice")} past the due date`
              : "Nothing is overdue"}
          </div>
        </div>
        <div className="kpi kpi-ok">
          <div className="kpi-label">Paid this month</div>
          <div className="kpi-value">
            {formatMoney(sum(paidThisMonth), s.currency)}
          </div>
          <div className="kpi-sub">
            {plural(paidThisMonth.length, "invoice")} paid
          </div>
        </div>
        <div className="kpi kpi-accent">
          <div className="kpi-label">Open quotes</div>
          <div className="kpi-value">
            {formatMoney(sum(openQuotes), s.currency)}
          </div>
          <div className="kpi-sub">
            {openQuotes.length === 0
              ? "No quotes waiting for a reply"
              : `${openQuotes.length} waiting for a reply`}
          </div>
        </div>
      </div>

      {isEmpty ? (
        <section className="card onboarding">
          <h2 className="section-title">Get your first invoice paid</h2>
          <p className="section-sub">
            Four short steps. You only need a client and one job.
          </p>
          <div className="steps">
            <div className="step">
              <div className="step-num">1</div>
              <div className="step-title">Add a client</div>
              <div className="step-text">
                Name, email and address. You can add more later.
              </div>
            </div>
            <div className="step">
              <div className="step-num">2</div>
              <div className="step-title">Write a quote</div>
              <div className="step-text">
                Add the jobs and the price. QuoteDeck does the totals.
              </div>
            </div>
            <div className="step">
              <div className="step-num">3</div>
              <div className="step-title">Mark it accepted</div>
              <div className="step-text">
                When the client says yes, turn it into an invoice in one click.
              </div>
            </div>
            <div className="step">
              <div className="step-num">4</div>
              <div className="step-title">Get paid</div>
              <div className="step-text">
                Send it, remind if needed, and mark it paid.
              </div>
            </div>
          </div>
          <div className="form-actions" style={{ marginTop: 18 }}>
            <Link className="btn btn-secondary" href="/clients/new">
              Add a client
            </Link>
            <Link className="btn btn-primary" href="/quotes/new">
              New quote
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="grid-2">
            <section className="card card-pad">
              <div className="section-head">
                <div>
                  <h2 className="section-title">Overdue invoices</h2>
                  <p className="section-sub">
                    Past the due date and not paid yet.
                  </p>
                </div>
                <Link className="section-link" href="/invoices?status=overdue">
                  View all
                </Link>
              </div>
              {overdue.length === 0 ? (
                <p className="empty">No overdue invoices. Good work.</p>
              ) : (
                <div className="list">
                  {overdue.map(({ inv, totals }) => (
                    <div className="list-item" key={inv.id}>
                      <div className="list-main">
                        <div className="list-title">
                          {clientName(inv.clientId)}
                        </div>
                        <div className="list-sub danger">
                          {inv.number} · {dueLabel(inv.dueDate, today)}
                        </div>
                      </div>
                      <div className="list-side">
                        <span className="amount">
                          {formatMoney(totals.total, s.currency)}
                        </span>
                        <Link
                          className="view-link"
                          href={`/invoices/${inv.id}`}
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card card-pad">
              <div className="section-head">
                <div>
                  <h2 className="section-title">Quotes awaiting a reply</h2>
                  <p className="section-sub">
                    Sent to clients and not accepted yet.
                  </p>
                </div>
                <Link className="section-link" href="/quotes?status=sent">
                  View all
                </Link>
              </div>
              {openQuotes.length === 0 ? (
                <p className="empty">No quotes waiting for a reply.</p>
              ) : (
                <div className="list">
                  {openQuotes.map(({ q, totals }) => (
                    <div className="list-item" key={q.id}>
                      <div className="list-main">
                        <div className="list-title">
                          {clientName(q.clientId)}
                        </div>
                        <div className="list-sub">
                          {q.number} · {expiryLabel(q.expiryDate, today)}
                        </div>
                      </div>
                      <div className="list-side">
                        <span className="amount">
                          {formatMoney(totals.total, s.currency)}
                        </span>
                        <Link className="view-link" href={`/quotes/${q.id}`}>
                          View
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="card table-card">
            <div style={{ padding: "18px 20px 10px" }}>
              <h2 className="section-title">Recent activity</h2>
              <p className="section-sub">
                The quotes and invoices you changed last.
              </p>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Client</th>
                    <th>Status</th>
                    <th className="num">Total</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((row) => (
                    <tr key={row.key}>
                      <td>
                        <Link className="row-link" href={row.href}>
                          {row.number}
                        </Link>
                        <div className="cell-sub">{row.kind}</div>
                      </td>
                      <td>{row.client}</td>
                      <td>
                        <StatusPill status={row.status} />
                      </td>
                      <td className="num">
                        {formatMoney(row.total, s.currency)}
                      </td>
                      <td className="cell-sub" style={{ whiteSpace: "nowrap" }}>
                        {formatDate(row.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
