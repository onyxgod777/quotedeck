"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { calcTotals, formatMoney } from "@/lib/calc";
import { saveInvoice, saveQuote } from "@/lib/actions";
import type { LineItem } from "@/lib/db";

type ClientOption = { id: string; name: string; company: string };

type ItemRow = {
  key: string;
  description: string;
  quantity: string;
  rate: string;
};

export type DocFormInitial = {
  id: string;
  number: string;
  clientId: string;
  issueDate: string;
  secondDate: string;
  taxRate: number;
  notes: string;
  terms: string;
  items: LineItem[];
};

let rowCounter = 0;
function newRow(): ItemRow {
  rowCounter += 1;
  return {
    key: `new-${rowCounter}-${Math.random().toString(36).slice(2, 8)}`,
    description: "",
    quantity: "1",
    rate: "",
  };
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

export function DocForm({
  kind,
  clients,
  currency,
  today,
  defaultSecondDate,
  defaultTaxRate,
  defaultNotes,
  defaultTerms,
  initial,
  error,
  cancelHref,
}: {
  kind: "quote" | "invoice";
  clients: ClientOption[];
  currency: string;
  today: string;
  defaultSecondDate: string;
  defaultTaxRate: number;
  defaultNotes: string;
  defaultTerms: string;
  initial?: DocFormInitial;
  error?: ReactNode;
  cancelHref: string;
}) {
  const isQuote = kind === "quote";
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [issueDate, setIssueDate] = useState(initial?.issueDate ?? today);
  const [secondDate, setSecondDate] = useState(
    initial?.secondDate ?? defaultSecondDate
  );
  const [taxRate, setTaxRate] = useState(
    String(initial?.taxRate ?? defaultTaxRate)
  );
  const [notes, setNotes] = useState(initial?.notes ?? defaultNotes);
  const [terms, setTerms] = useState(initial?.terms ?? defaultTerms);
  const [items, setItems] = useState<ItemRow[]>(() =>
    initial && initial.items.length > 0
      ? initial.items.map((item) => ({
          key: item.id,
          description: item.description,
          quantity: String(item.quantity),
          rate: String(item.rate),
        }))
      : [newRow()]
  );

  const action = isQuote ? saveQuote : saveInvoice;
  const tax = Number.parseFloat(taxRate) || 0;
  const totals = calcTotals(
    items.map((item) => ({
      quantity: Number.parseFloat(item.quantity) || 0,
      rate: Number.parseFloat(item.rate) || 0,
    })),
    tax
  );
  const itemsPayload = JSON.stringify(
    items
      .filter((item) => item.description.trim() !== "")
      .map((item) => ({
        description: item.description.trim(),
        quantity: Number.parseFloat(item.quantity) || 0,
        rate: Number.parseFloat(item.rate) || 0,
      }))
  );

  function updateItem(key: string, patch: Partial<ItemRow>) {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item))
    );
  }

  function addItem() {
    setItems((prev) => [...prev, newRow()]);
  }

  function removeItem(key: string) {
    setItems((prev) =>
      prev.length > 1 ? prev.filter((item) => item.key !== key) : prev
    );
  }

  if (clients.length === 0) {
    return (
      <div className="card card-pad">
        <h2 className="section-title">Add a client first</h2>
        <p className="empty">
          Every {isQuote ? "quote" : "invoice"} needs a client. Add one, then
          come back.
        </p>
        <div style={{ marginTop: 14 }}>
          <Link className="btn btn-primary" href="/clients/new">
            Add a client
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="card form-card">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="items" value={itemsPayload} />
      {error ? <div className="banner banner-error">{error}</div> : null}

      <section className="form-section">
        <h2 className="form-section-title">Who is it for?</h2>
        <div className="form-grid">
          <label className="field span-2">
            <span>Client</span>
            <select
              name="clientId"
              className="select"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              required
            >
              <option value="" disabled>
                Select a client…
              </option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                  {client.company && client.company !== client.name
                    ? ` — ${client.company}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Issue date</span>
            <input
              type="date"
              name="issueDate"
              className="input"
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>{isQuote ? "Valid until" : "Payment due"}</span>
            <input
              type="date"
              name={isQuote ? "expiryDate" : "dueDate"}
              className="input"
              value={secondDate}
              onChange={(event) => setSecondDate(event.target.value)}
              required
            />
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Line items</h2>
        <div className="items-editor">
          <div className="items-scroll">
            <div className="items-inner">
              <div className="items-head" aria-hidden="true">
                <span>Description</span>
                <span className="num">Qty</span>
                <span className="num">Rate</span>
                <span className="num">Amount</span>
                <span />
              </div>
              {items.map((item, index) => {
                const quantity = Number.parseFloat(item.quantity) || 0;
                const rate = Number.parseFloat(item.rate) || 0;
                return (
                  <div className="item-row" key={item.key}>
                    <input
                      className="input"
                      aria-label="Description"
                      placeholder="e.g. Install 12 recessed LED lights"
                      value={item.description}
                      onChange={(event) =>
                        updateItem(item.key, {
                          description: event.target.value,
                        })
                      }
                      required={index === 0}
                      maxLength={200}
                    />
                    <input
                      className="input num"
                      aria-label="Quantity"
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.quantity}
                      onChange={(event) =>
                        updateItem(item.key, { quantity: event.target.value })
                      }
                    />
                    <input
                      className="input num"
                      aria-label="Rate"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={item.rate}
                      onChange={(event) =>
                        updateItem(item.key, { rate: event.target.value })
                      }
                    />
                    <span className="line-total">
                      {formatMoney(quantity * rate, currency)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Remove item"
                      title="Remove item"
                      onClick={() => removeItem(item.key)}
                      disabled={items.length === 1}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="items-foot">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={addItem}
            >
              + Add line item
            </button>
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-grid">
          <label className="field">
            <span>Notes on the {isQuote ? "quote" : "invoice"}</span>
            <textarea
              name="notes"
              className="textarea"
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Terms</span>
            <textarea
              name="terms"
              className="textarea"
              rows={4}
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
            />
          </label>
        </div>
      </section>

      <div className="form-bottom">
        <div className="totals-box">
          <label
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              fontSize: 13,
              fontWeight: 600,
              color: "#344054",
            }}
          >
            <span>Tax rate (%)</span>
            <input
              type="number"
              name="taxRate"
              className="input"
              style={{ width: 96, textAlign: "right" }}
              min="0"
              max="100"
              step="0.01"
              value={taxRate}
              onChange={(event) => setTaxRate(event.target.value)}
            />
          </label>
          <div className="totals-row">
            <span>Subtotal</span>
            <span>{formatMoney(totals.subtotal, currency)}</span>
          </div>
          <div className="totals-row">
            <span>Tax ({tax}%)</span>
            <span>{formatMoney(totals.tax, currency)}</span>
          </div>
          <div className="totals-row total">
            <span>Total</span>
            <span>{formatMoney(totals.total, currency)}</span>
          </div>
        </div>
        <div className="form-actions">
          <Link className="btn btn-secondary" href={cancelHref}>
            Cancel
          </Link>
          <SubmitButton label={`Save ${isQuote ? "quote" : "invoice"}`} />
        </div>
      </div>
    </form>
  );
}
