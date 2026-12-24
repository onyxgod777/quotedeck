import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: `Privacy Policy — ${SITE_NAME}`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <section>
        <h2>1. What we collect</h2>
        <ul>
          <li>
            <strong>Account details:</strong> your business name, your name,
            your email address, and your password. The password is stored in
            scrambled form (a one-way hash), not as plain text.
          </li>
          <li>
            <strong>Workspace content:</strong> the clients you add (name,
            company, email, phone and address), the quotes and invoices you
            write (line items, amounts, tax, notes, terms, status and dates),
            and the business settings you save.
          </li>
          <li>
            <strong>Billing details:</strong> if you start a paid plan, our
            payment provider Stripe sends us a customer ID, a subscription ID
            and the status of your plan. We do not receive or store your full
            card number. Stripe holds your card details.
          </li>
          <li>
            <strong>Sign-in cookie:</strong> one cookie called{" "}
            <code>qd_session</code> keeps you signed in for up to 30 days. The
            site does not use advertising or analytics trackers.
          </li>
        </ul>
      </section>

      <section>
        <h2>2. How we use your information</h2>
        <ul>
          <li>to let you sign in and use your workspace;</li>
          <li>
            to show your clients, quotes and invoices, and to count your plan
            limits;
          </li>
          <li>to manage your plan and payments through Stripe;</li>
          <li>to answer your support emails;</li>
          <li>to keep the service safe and stop abuse;</li>
          <li>to meet our legal duties.</li>
        </ul>
      </section>

      <section>
        <h2>3. Who we share it with</h2>
        <p>We do not sell your data. We share it only with:</p>
        <ul>
          <li>
            <strong>Stripe</strong>, our payment provider, to take monthly
            payments and run the billing portal;
          </li>
          <li>
            <strong>Render</strong>, our hosting provider, which runs the site
            and stores the database;
          </li>
          <li>
            <strong>Resend</strong>, our email provider, to send quotes,
            invoices, reminders and password reset emails;
          </li>
          <li>
            others, if the law requires it or if it is needed to protect the
            service or its users.
          </li>
        </ul>
        <p>
          These providers process the data for us and under their own
          agreements with us.
        </p>
      </section>

      <section>
        <h2>4. Your clients' details</h2>
        <p>
          You decide what you enter about your own clients. You are responsible
          for having a lawful reason to store their details, and for keeping
          them correct.
        </p>
      </section>

      <section>
        <h2>5. How long we keep information</h2>
        <p>
          We keep your account and workspace content while your workspace is
          open. When you ask us to close your workspace, we delete its content
          within 30 days. Copies in backups may take up to 90 days to clear.
          Billing records may be kept longer where tax or other law requires
          it.
        </p>
      </section>

      <section>
        <h2>6. Your choices</h2>
        <p>
          You can ask us to show you, correct, export or delete your personal
          data. Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We may need
          to confirm who you are before we act on a request.
        </p>
      </section>

      <section>
        <h2>7. Security</h2>
        <p>
          We take steps to protect your data: passwords are stored in a
          one-way hash, the sign-in cookie is not readable by scripts, and the
          site is served over HTTPS. No method of storage or sending data is
          fully secure, so keep your own copies of important documents.
        </p>
      </section>

      <section>
        <h2>8. Changes to this policy</h2>
        <p>
          We may update this policy. The date at the top of this page shows
          when it last changed.
        </p>
      </section>

      <section>
        <h2>9. Contact</h2>
        <p>
          Questions about privacy or your data? Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
    </LegalPage>
  );
}
