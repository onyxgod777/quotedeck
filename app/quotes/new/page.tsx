import Link from "next/link";
import { DocForm } from "@/components/DocForm";
import { PageHead } from "@/components/PageHead";
import { addDays, todayISO } from "@/lib/calc";
import { requireData } from "@/lib/auth";

export default async function NewQuotePage({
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
        <Link className="crumb" href="/quotes">
          ← All quotes
        </Link>
      </div>
      <PageHead
        title="New quote"
        subtitle="Add the work and the price. The quote gets the next number when you save it."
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
        cancelHref="/quotes"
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
