import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Terms of Service — ${SITE_NAME}`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <section>
        <h2>1. About QuoteDeck</h2>
        <p>
          {SITE_NAME} is an online tool for service businesses. It keeps a list
          of your clients, helps you write quotes and invoices, turns an
          accepted quote into an invoice, and shows which invoices are paid,
          unpaid or overdue.
        </p>
        <p>
          {SITE_NAME} does not take payments from your clients. You record the
          payments you get and mark an invoice as paid.
        </p>
      </section>

      <section>
        <h2>2. Your account</h2>
        <p>
          You need an account to use {SITE_NAME}. Give true and current
          information when you create it. Keep your password safe, and tell us
          at once if you think someone else has used your account.
        </p>
        <p>
          You are responsible for what happens in your workspace, including
          anything your team or anyone you give access to does there.
        </p>
      </section>

      <section>
        <h2>3. Plans and billing</h2>
        <p>
          {SITE_NAME} has a free Starter plan and paid monthly plans. The
          current plans and prices are shown on the landing page and on the
          Billing page inside your workspace.
        </p>
        <ul>
          <li>
            Starter is free, with limits on clients and on quotes and invoices
            per month as shown on the Billing page.
          </li>
          <li>
            Paid plans are billed monthly in advance in US dollars through
            Stripe, our payment provider. They renew each month until you
            cancel them.
          </li>
          <li>
            If a monthly payment fails, Stripe retries it. If it still cannot
            be taken, the workspace goes back to Starter.
          </li>
          <li>
            Plan limits apply as shown on the Billing page. QuoteDeck may stop
            you from adding clients, quotes or invoices that go over the limit
            of your plan for the current month.
          </li>
        </ul>
      </section>

      <section>
        <h2>4. Changing or cancelling a plan</h2>
        <p>
          You can change between paid plans or cancel a paid plan at any time
          from the Billing page and the Manage billing page, which is run by
          Stripe. When you cancel, your paid plan stays active until the end of
          the month you have paid for, and then the workspace returns to
          Starter. You are not charged again after you cancel.
        </p>
        <p>
          See our Refund Policy for how cancellations and refunds work.
        </p>
      </section>

      <section>
        <h2>5. Your content</h2>
        <p>
          You keep all rights to the client details, quotes and invoices you
          enter into {SITE_NAME}. You give us permission to store, process and
          show this content only to run the service for you.
        </p>
        <p>
          You are responsible for the content you enter and for having a lawful
          reason to keep the details of your clients.
        </p>
      </section>

      <section>
        <h2>6. Acceptable use</h2>
        <p>When you use {SITE_NAME}, you agree not to:</p>
        <ul>
          <li>break any law or the rights of other people;</li>
          <li>
            try to open, change or delete another business or another person's
            workspace or data;
          </li>
          <li>
            probe, overload or break the service, or get around its security or
            plan limits;
          </li>
          <li>send spam or content that is false, abusive or harmful.</li>
        </ul>
      </section>

      <section>
        <h2>7. Service changes and end of service</h2>
        <p>
          We may add, change or remove parts of {SITE_NAME} over time. We may
          close a workspace that breaks these terms or that puts the service or
          other users at risk. If we stop the service entirely, we will give
          reasonable notice by email or on the site.
        </p>
      </section>

      <section>
        <h2>8. No warranty</h2>
        <p>
          {SITE_NAME} is provided as it is. We do not promise that it will be
          free of errors or always available. Keep your own copies of important
          quotes and invoices: you can print or save any of them as a PDF from
          the app.
        </p>
      </section>

      <section>
        <h2>9. Limit of liability</h2>
        <p>
          To the extent the law allows, {SITE_NAME} is not liable for lost
          profits, lost data, or indirect or consequential loss. Our total
          liability for any claim about the service is limited to the amount
          you paid us for {SITE_NAME} in the 3 months before the claim.
        </p>
      </section>

      <section>
        <h2>10. Changes to these terms</h2>
        <p>
          We may update these terms. The date at the top of this page shows
          when they last changed. If you keep using {SITE_NAME} after a change,
          you accept the new terms.
        </p>
      </section>

      <section>
        <h2>11. Contact</h2>
        <p>
          Questions about these terms? Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
    </LegalPage>
  );
}
