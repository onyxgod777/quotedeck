import Link from "next/link";
import { ClientForm } from "@/components/ClientForm";
import { PageHead } from "@/components/PageHead";

export default async function NewClientPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href="/clients">
          ← All clients
        </Link>
      </div>
      <PageHead
        title="Add client"
        subtitle="Only the name is required. Contact details go on quotes and invoices."
      />
      <ClientForm
        error={
          sp.error === "name" ? (
            "Enter a client name."
          ) : sp.error === "limit" ? (
            <>
              You reached the client limit of your plan. <Link href="/billing">See
              plans</Link> to add more clients.
            </>
          ) : null
        }
      />
    </>
  );
}
