import type {
  EffectiveInvoiceStatus,
  EffectiveQuoteStatus,
  Invoice,
  Quote,
} from "./db";

export const CURRENCIES = [
  { code: "USD", label: "USD — US dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British pound" },
  { code: "CAD", label: "CAD — Canadian dollar" },
  { code: "AUD", label: "AUD — Australian dollar" },
  { code: "NZD", label: "NZD — New Zealand dollar" },
  { code: "INR", label: "INR — Indian rupee" },
  { code: "SGD", label: "SGD — Singapore dollar" },
];

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calcTotals(
  items: { quantity: number; rate: number }[],
  taxRate: number
): { subtotal: number; tax: number; total: number } {
  const subtotal = round2(
    items.reduce(
      (sum, item) =>
        sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0),
      0
    )
  );
  const tax = round2((subtotal * (Number(taxRate) || 0)) / 100);
  return { subtotal, tax, total: round2(subtotal + tax) };
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : String(round2(qty));
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return formatDate(iso.slice(0, 10));
}

export function daysFromToday(targetISO: string, today: string): number {
  const toUTC = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUTC(targetISO) - toUTC(today)) / 86400000);
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function dueLabel(dateISO: string, today: string): string {
  const diff = daysFromToday(dateISO, today);
  if (diff === 0) return "Due today";
  if (diff > 0) return `Due in ${plural(diff, "day")}`;
  return `${plural(-diff, "day")} overdue`;
}

export function expiryLabel(dateISO: string, today: string): string {
  const diff = daysFromToday(dateISO, today);
  if (diff === 0) return "Expires today";
  if (diff > 0) return `Expires in ${plural(diff, "day")}`;
  return `Expired ${plural(-diff, "day")} ago`;
}

export function effectiveQuoteStatus(
  quote: Quote,
  today: string
): EffectiveQuoteStatus {
  if (quote.status === "sent" && quote.expiryDate < today) return "expired";
  return quote.status;
}

export function effectiveInvoiceStatus(
  invoice: Invoice,
  today: string
): EffectiveInvoiceStatus {
  if (invoice.status === "sent" && invoice.dueDate < today) return "overdue";
  return invoice.status;
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Draft",
    sent: "Sent",
    accepted: "Accepted",
    declined: "Declined",
    expired: "Expired",
    paid: "Paid",
    overdue: "Overdue",
  };
  return labels[status] ?? status;
}
