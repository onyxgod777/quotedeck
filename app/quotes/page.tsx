import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { StatusPill } from "@/components/StatusPill";
import { requireData } from "@/lib/auth";
import {
  calcTotals,
  effectiveQuoteStatus,
  expiryLabel,
  formatDate,
  formatMoney,
  todayISO,
} from "@/lib/calc";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "sent", label: "Sent" },
  { key: "accepted", label: "Accepted" },
  { key: "declined", label: "Declined" },
  { key: "expired", label: "Expired" },
];

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const filter = FILTERS.some((f) => f.key === sp.status)
    ? (sp.status as string)
    : "all";
  const db = await requireData();
  const today = todayISO();
  const s = db.settings;

  const clientName = (id: string) =>
    db.clients.find((c) => c.id === id)?.name ?? "Unknown client";

  const rows = db.quotes
    .map((q) => ({
      q,
      totals: calcTotals(q.items, q.taxRate),
      status: effectiveQuoteStatus(q, today),
    }))
    .sort(
      (a, b) =>
        b.q.issueDate.localeCompare(a.q.issueDate) ||
        b.q.createdAt.localeCompare(a.q.createdAt)
    );

  const counts: Record<string, number> = { all: rows.length };
  for (const row of rows) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }

  const filtered =
    filter === "all" ? rows : rows.filter((row) => row.status === filter);

  return (
    <>
      <PageHead
        title="Quotes"
        subtitle="Send a price, follow it up, and turn a yes into an invoice."
      >
        <Link className="btn btn-primary" href="/quotes/new">
          New quote
        </Link>
      </PageHead>

      <div className="chips">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/quotes" : `/quotes?status=${f.key}`}
            className={`chip${filter === f.key ? " active" : ""}`}
          >
            {f.label}
            {counts[f.key] ? ` (${counts[f.key]})` : ""}
          </Link>
        ))}
      </div>

      <section className="card table-card">
        {filtered.length === 0 ? (
          <div className="card-pad">
            <p className="empty" style={{ paddingTop: 0 }}>
              {rows.length === 0
                ? "No quotes yet. Create your first one and send it to a client."
                : "No quotes with this status."}
            </p>
            {rows.length === 0 ? (
              <div style={{ marginTop: 12 }}>
                <Link className="btn btn-primary" href="/quotes/new">
                  New quote
                </Link>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Quote</th>
                  <th>Client</th>
                  <th>Issued</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th className="num">Total</th>
                  <th className="col-actions">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ q, totals, status }) => (
                  <tr key={q.id}>
                    <td>
                      <Link className="row-link" href={`/quotes/${q.id}`}>
                        {q.number}
                      </Link>
                    </td>
                    <td>{clientName(q.clientId)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatDate(q.issueDate)}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatDate(q.expiryDate)}
                      {status === "sent" ? (
                        <div className="cell-sub">
                          {expiryLabel(q.expiryDate, today)}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <StatusPill status={status} />
                    </td>
                    <td className="num">
                      {formatMoney(totals.total, s.currency)}
                    </td>
                    <td className="col-actions">
                      <Link
                        className="view-link"
                        href={`/quotes/${q.id}`}
                        aria-label={`Open quote ${q.number}`}
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
