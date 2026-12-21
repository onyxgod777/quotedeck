import Link from "next/link";
import { DocForm } from "@/components/DocForm";
import { PageHead } from "@/components/PageHead";
import { addDays, todayISO } from "@/lib/calc";
import { requireData } from "@/lib/auth";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const db = await requireData();
  const today = todayISO();
  const s = db.settings;

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href="/invoices">
          ← All invoices
        </Link>
      </div>
      <PageHead
        title="New invoice"
        subtitle="Bill a client for a job. The invoice gets the next number when you save it."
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
        cancelHref="/invoices"
        error={
          sp.error === "limit" ? (
            <>
              You reached the quote and invoice limit of your plan for this
              month. <Link href="/billing">See plans</Link> to add more.
            </>
          ) : sp.error ? (
            "Pick a client and add at least one line item with a description."
          ) : null
        }
      />
    </>
  );
}
