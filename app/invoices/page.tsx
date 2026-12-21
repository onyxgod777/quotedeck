import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { StatusPill } from "@/components/StatusPill";
import { requireData } from "@/lib/auth";
import {
  calcTotals,
  dueLabel,
  effectiveInvoiceStatus,
  formatDate,
  formatMoney,
  todayISO,
} from "@/lib/calc";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "sent", label: "Sent" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
];

export default async function InvoicesPage({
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

  const rows = db.invoices
    .map((inv) => ({
      inv,
      totals: calcTotals(inv.items, inv.taxRate),
      status: effectiveInvoiceStatus(inv, today),
    }))
    .sort(
      (a, b) =>
        b.inv.issueDate.localeCompare(a.inv.issueDate) ||
        b.inv.createdAt.localeCompare(a.inv.createdAt)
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
        title="Invoices"
        subtitle="Track what is paid, what is late, and what is still a draft."
      >
        <Link className="btn btn-primary" href="/invoices/new">
          New invoice
        </Link>
      </PageHead>

      <div className="chips">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/invoices" : `/invoices?status=${f.key}`}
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
                ? "No invoices yet. Create one, or convert an accepted quote."
                : "No invoices with this status."}
            </p>
            {rows.length === 0 ? (
              <div style={{ marginTop: 12 }}>
                <Link className="btn btn-primary" href="/invoices/new">
                  New invoice
                </Link>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Issued</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th className="num">Total</th>
                  <th className="col-actions">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ inv, totals, status }) => (
                  <tr key={inv.id}>
                    <td>
                      <Link className="row-link" href={`/invoices/${inv.id}`}>
                        {inv.number}
                      </Link>
                    </td>
                    <td>{clientName(inv.clientId)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatDate(inv.issueDate)}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatDate(inv.dueDate)}
                      {status === "sent" || status === "overdue" ? (
                        <div
                          className={`cell-sub${status === "overdue" ? " list-sub danger" : ""}`}
                        >
                          {dueLabel(inv.dueDate, today)}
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
                        href={`/invoices/${inv.id}`}
                        aria-label={`Open invoice ${inv.number}`}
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
