import { PageHead } from "@/components/PageHead";
import { saveSettings } from "@/lib/actions";
import { CURRENCIES } from "@/lib/calc";
import { requireData } from "@/lib/auth";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const sp = await searchParams;
  const db = await requireData();
  const s = db.settings;

  return (
    <>
      <PageHead
        title="Settings"
        subtitle="These details appear on every quote and invoice you send."
      />

      {sp.saved === "1" ? (
        <div className="banner banner-success no-print">
          Settings saved. New quotes and invoices will use these details.
        </div>
      ) : null}

      <form action={saveSettings} className="card form-card">
        <section className="form-section">
          <h2 className="form-section-title">Business details</h2>
          <div className="form-grid">
            <label className="field span-2">
              <span>Business name</span>
              <input
                name="businessName"
                className="input"
                defaultValue={s.businessName}
                required
                maxLength={120}
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                name="email"
                type="email"
                className="input"
                defaultValue={s.email}
                maxLength={160}
              />
            </label>
            <label className="field">
              <span>Phone</span>
              <input
                name="phone"
                type="tel"
                className="input"
                defaultValue={s.phone}
                maxLength={60}
              />
            </label>
            <label className="field span-2">
              <span>Address</span>
              <textarea
                name="address"
                className="textarea"
                rows={3}
                defaultValue={s.address}
                maxLength={400}
              />
            </label>
          </div>
        </section>

        <section className="form-section">
          <h2 className="form-section-title">Quote and invoice defaults</h2>
          <div className="form-grid">
            <label className="field">
              <span>Currency</span>
              <select
                name="currency"
                className="select"
                defaultValue={s.currency}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Default tax rate (%)</span>
              <input
                name="defaultTaxRate"
                type="number"
                className="input"
                min="0"
                max="100"
                step="0.01"
                defaultValue={s.defaultTaxRate}
              />
            </label>
            <label className="field">
              <span>Payment terms (days)</span>
              <input
                name="paymentTermsDays"
                type="number"
                className="input"
                min="0"
                max="365"
                step="1"
                defaultValue={s.paymentTermsDays}
              />
              <span className="field-hint">
                New invoices are due this many days after the issue date.
              </span>
            </label>
            <div className="field" aria-hidden="true" />
            <label className="field">
              <span>Quote number prefix</span>
              <input
                name="quotePrefix"
                className="input"
                defaultValue={s.quotePrefix}
                maxLength={8}
                placeholder="Q-"
              />
              <span className="field-hint">
                Example: {s.quotePrefix}
                {String(s.nextQuoteNumber).padStart(4, "0")}
              </span>
            </label>
            <label className="field">
              <span>Next quote number</span>
              <input
                name="nextQuoteNumber"
                type="number"
                className="input"
                min="1"
                step="1"
                defaultValue={s.nextQuoteNumber}
              />
            </label>
            <label className="field">
              <span>Invoice number prefix</span>
              <input
                name="invoicePrefix"
                className="input"
                defaultValue={s.invoicePrefix}
                maxLength={8}
                placeholder="INV-"
              />
              <span className="field-hint">
                Example: {s.invoicePrefix}
                {String(s.nextInvoiceNumber).padStart(4, "0")}
              </span>
            </label>
            <label className="field">
              <span>Next invoice number</span>
              <input
                name="nextInvoiceNumber"
                type="number"
                className="input"
                min="1"
                step="1"
                defaultValue={s.nextInvoiceNumber}
              />
            </label>
          </div>
        </section>

        <section className="form-section">
          <h2 className="form-section-title">Default text</h2>
          <div className="form-grid">
            <label className="field">
              <span>Notes</span>
              <textarea
                name="defaultNotes"
                className="textarea"
                rows={3}
                defaultValue={s.defaultNotes}
                maxLength={1000}
              />
            </label>
            <label className="field">
              <span>Terms</span>
              <textarea
                name="defaultTerms"
                className="textarea"
                rows={3}
                defaultValue={s.defaultTerms}
                maxLength={2000}
              />
            </label>
          </div>
        </section>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary">
            Save settings
          </button>
        </div>
      </form>
    </>
  );
}
