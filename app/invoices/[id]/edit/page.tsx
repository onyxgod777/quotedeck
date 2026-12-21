import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DocForm } from "@/components/DocForm";
import { PageHead } from "@/components/PageHead";
import { addDays, todayISO } from "@/lib/calc";
import { requireData } from "@/lib/auth";

export default async function EditInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await requireData();
  const invoice = db.invoices.find((i) => i.id === id);
  if (!invoice) notFound();
  if (invoice.status !== "draft") redirect(`/invoices/${invoice.id}`);

  const today = todayISO();
  const s = db.settings;

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href={`/invoices/${invoice.id}`}>
          ← Invoice {invoice.number}
        </Link>
      </div>
      <PageHead
        title={`Edit ${invoice.number}`}
        subtitle="You can edit an invoice until you mark it as sent."
      />
      <DocForm
        kind="invoice"
        clients={db.clients.map((c) => ({
          id: c.id,
          name: c.name,
          company: c.company,
        }))}
        currency={s.currency}
        today={today}
        defaultSecondDate={addDays(today, s.paymentTermsDays)}
        defaultTaxRate={s.defaultTaxRate}
        defaultNotes={s.defaultNotes}
        defaultTerms={s.defaultTerms}
        cancelHref={`/invoices/${invoice.id}`}
        error={
          sp.error
            ? "Pick a client and add at least one line item with a description."
            : null
        }
        initial={{
          id: invoice.id,
          number: invoice.number,
          clientId: invoice.clientId,
          issueDate: invoice.issueDate,
          secondDate: invoice.dueDate,
          taxRate: invoice.taxRate,
          notes: invoice.notes,
          terms: invoice.terms,
          items: invoice.items,
        }}
      />
    </>
  );
}
