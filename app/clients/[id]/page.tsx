import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientForm } from "@/components/ClientForm";
import { PageHead } from "@/components/PageHead";
import { requireData } from "@/lib/auth";

export default async function EditClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = await requireData();
  const client = db.clients.find((c) => c.id === id);
  if (!client) notFound();

  return (
    <>
      <div className="crumb-row no-print">
        <Link className="crumb" href="/clients">
          ← All clients
        </Link>
      </div>
      <PageHead
        title="Edit client"
        subtitle={`${client.name}${client.company ? ` · ${client.company}` : ""}`}
      />
      <ClientForm
        initial={client}
        error={sp.error === "name" ? "Enter a client name." : null}
      />
    </>
  );
}
