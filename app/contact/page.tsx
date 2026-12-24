import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/PublicShell";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Contact — ${SITE_NAME}`,
};

export default function ContactPage() {
  return (
    <PublicShell>
      <article className="card contact-card">
        <h1 className="page-title">Contact {SITE_NAME}</h1>
        <p className="page-sub">
          A question about your account, a paid plan or a refund? Email us.
        </p>
        <a className="contact-email" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        <p className="contact-text">
          Write from the email address of your {SITE_NAME} account. If your
          question is about a payment, include the date, the amount and the
          last four digits of the card.
        </p>
        <p className="contact-text">
          We will reply as soon as we can, usually within 2 business days. You
          can also read our <Link href="/terms">Terms of Service</Link>,{" "}
          <Link href="/privacy">Privacy Policy</Link> and{" "}
          <Link href="/refunds">Refund Policy</Link>.
        </p>
      </article>
    </PublicShell>
  );
}
