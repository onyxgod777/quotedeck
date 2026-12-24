import type { ReactNode } from "react";
import { PublicShell } from "./PublicShell";
import { LEGAL_UPDATED } from "@/lib/site";

/** Card layout for the Terms, Privacy and Refund pages. */
export function LegalPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <PublicShell>
      <article className="card legal-card">
        <h1 className="page-title">{title}</h1>
        <p className="legal-date">Last updated: {LEGAL_UPDATED}</p>
        <div className="legal-body">{children}</div>
      </article>
    </PublicShell>
  );
}
