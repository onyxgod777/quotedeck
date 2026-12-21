import Link from "next/link";
import type { ReactNode } from "react";
import { saveClient } from "@/lib/actions";
import type { Client } from "@/lib/db";

export function ClientForm({
  initial,
  error,
}: {
  initial?: Client;
  error?: ReactNode;
}) {
  return (
    <form action={saveClient} className="card form-card narrow">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {error ? <div className="banner banner-error">{error}</div> : null}
      <div className="form-grid">
        <label className="field span-2">
          <span>Name</span>
          <input
            name="name"
            className="input"
            defaultValue={initial?.name ?? ""}
            required
            maxLength={120}
            placeholder="e.g. Maya Chen"
          />
        </label>
        <label className="field span-2">
          <span>
            Company <em className="field-hint">(optional)</em>
          </span>
          <input
            name="company"
            className="input"
            defaultValue={initial?.company ?? ""}
            maxLength={120}
            placeholder="e.g. Chen Dental Studio"
          />
        </label>
        <label className="field">
          <span>Email</span>
          <input
            name="email"
            type="email"
            className="input"
            defaultValue={initial?.email ?? ""}
            maxLength={160}
            placeholder="name@company.com"
          />
        </label>
        <label className="field">
          <span>Phone</span>
          <input
            name="phone"
            type="tel"
            className="input"
            defaultValue={initial?.phone ?? ""}
            maxLength={60}
            placeholder="(555) 010-3312"
          />
        </label>
        <label className="field span-2">
          <span>Address</span>
          <textarea
            name="address"
            className="textarea"
            rows={3}
            defaultValue={initial?.address ?? ""}
            maxLength={400}
            placeholder="Street, city, state, ZIP"
          />
        </label>
      </div>
      <div className="form-actions" style={{ marginTop: 20 }}>
        <Link className="btn btn-secondary" href="/clients">
          Cancel
        </Link>
        <button type="submit" className="btn btn-primary">
          Save client
        </button>
      </div>
    </form>
  );
}
