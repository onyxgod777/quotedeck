import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Refund Policy — ${SITE_NAME}`,
};

export default function RefundPage() {
  return (
    <LegalPage title="Refund Policy">
      <section>
        <h2>1. Monthly plans</h2>
        <p>
          {SITE_NAME} Pro (US$19 per month) and Business (US$49 per month) are
          paid monthly in advance in US dollars. Starter is free.
        </p>
      </section>

      <section>
        <h2>2. Cancel any time</h2>
        <p>
          You can cancel from the Billing page in your workspace or from Manage
          billing, which is run by Stripe. When you cancel, your plan stays
          active until the end of the month you have already paid for. You are
          not charged again after that, and the workspace then returns to
          Starter.
        </p>
      </section>

      <section>
        <h2>3. No part-month refunds</h2>
        <p>
          We do not refund part of a month when you cancel, change plan or stop
          using the service. If you change between Pro and Business, the new
          plan and price apply right away, and your next monthly payment uses
          the new price. This does not affect any rights you have under the law
          that applies to you.
        </p>
      </section>

      <section>
        <h2>4. Wrong or duplicate charges</h2>
        <p>
          If you were charged twice, charged after you cancelled, or charged by
          mistake, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with the email
          address of your account and the date or receipt number of the
          payment. We will check it and refund a confirmed error in full.
        </p>
      </section>

      <section>
        <h2>5. How refunds are paid</h2>
        <p>
          Refunds go back to the same card through Stripe. Stripe usually marks
          a refund as complete within one day. Your bank usually shows the
          money back on your card in 5 to 10 business days after that.
        </p>
      </section>

      <section>
        <h2>6. Your legal rights</h2>
        <p>
          Nothing in this policy takes away rights you have under the consumer
          law that applies to you.
        </p>
      </section>

      <section>
        <h2>7. Contact</h2>
        <p>
          Questions about a payment or a refund? Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. You can also
          read our <Link href="/terms">Terms of Service</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
