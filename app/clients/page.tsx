import Link from "next/link";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { PageHead } from "@/components/PageHead";
import { deleteClient } from "@/lib/actions";
import { requireData } from "@/lib/auth";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const db = await requireData();

  const errorText =
    sp.error === "in-use"
      ? "This client has quotes or invoices. Delete those first, or keep the client."
      : sp.error === "name"
        ? "Enter a client name."
        : null;

  return (
    <>
      <PageHead
        title="Clients"
        subtitle="People and companies you send quotes and invoices to."
      >
        <Link className="btn btn-primary" href="/clients/new">
          Add client
        </Link>
      </PageHead>

      {errorText ? (
        <div className="banner banner-error no-print">{errorText}</div>
      ) : null}

      <section className="card table-card">
        {db.clients.length === 0 ? (
          <div className="card-pad">
            <p className="empty" style={{ paddingTop: 0 }}>
              No clients yet. Add your first client to start writing quotes.
            </p>
            <div style={{ marginTop: 12 }}>
              <Link className="btn btn-primary" href="/clients/new">
                Add client
              </Link>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Contact</th>
                  <th className="num">Quotes</th>
                  <th className="num">Invoices</th>
                  <th className="col-actions">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {db.clients.map((client) => {
                  const quoteCount = db.quotes.filter(
                    (q) => q.clientId === client.id
                  ).length;
                  const invoiceCount = db.invoices.filter(
                    (i) => i.clientId === client.id
                  ).length;
                  return (
                    <tr key={client.id}>
                      <td>
                        <div className="cell-strong">{client.name}</div>
                        {client.company ? (
                          <div className="cell-sub">{client.company}</div>
                        ) : null}
                      </td>
                      <td>
                        {client.email ? (
                          <div>{client.email}</div>
                        ) : null}
                        {client.phone ? (
                          <div className="cell-sub">{client.phone}</div>
                        ) : null}
                        {!client.email && !client.phone ? (
                          <span className="cell-sub">No contact details</span>
                        ) : null}
                      </td>
                      <td className="num">{quoteCount}</td>
                      <td className="num">{invoiceCount}</td>
                      <td className="col-actions">
                        <div className="cell-actions">
                          <Link
                            className="view-link"
                            href={`/clients/${client.id}`}
                          >
                            Edit
                          </Link>
                          <form action={deleteClient}>
                            <input
                              type="hidden"
                              name="id"
                              value={client.id}
                            />
                            <ConfirmSubmit
                              className="link-danger"
                              message={`Delete ${client.name}? This cannot be undone.`}
                            >
                              Delete
                            </ConfirmSubmit>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
