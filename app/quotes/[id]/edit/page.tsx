import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DocForm } from "@/components/DocForm";
import { PageHead } from "@/components/PageHead";
import { addDays, todayISO } from "@/lib/calc";
import { requireData } from "@/lib/auth";

export default async function EditQuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await requireData();
  const quote = db.quotes.find((q) => q.id === id);
  if (!quote) notFound();
  if (quote.invoiceId) redirect(`/quotes/${quote.id}`);

  const today = todayISO();
  const s = db.settings;

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href={`/quotes/${quote.id}`}>
          ← Quote {quote.number}
        </Link>
      </div>
      <PageHead
        title={`Edit ${quote.number}`}
        subtitle="Changes show on the quote as soon as you save."
      />
      <DocForm
        kind="quote"
        clients={db.clients.map((c) => ({
          id: c.id,
          name: c.name,
          company: c.company,
        }))}
        currency={s.currency}
        today={today}
        defaultSecondDate={addDays(today, 30)}
        defaultTaxRate={s.defaultTaxRate}
        defaultNotes={s.defaultNotes}
        defaultTerms={s.defaultTerms}
        cancelHref={`/quotes/${quote.id}`}
        error={
          sp.error
            ? "Pick a client and add at least one line item with a description."
            : null
        }
        initial={{
          id: quote.id,
          number: quote.number,
          clientId: quote.clientId,
          issueDate: quote.issueDate,
          secondDate: quote.expiryDate,
          taxRate: quote.taxRate,
          notes: quote.notes,
          terms: quote.terms,
          items: quote.items,
        }}
      />
    </>
  );
}
