import crypto from "node:crypto";
import { Pool, types, type PoolClient } from "pg";
import { addDays, todayISO } from "./calc";

export type QuoteStatus = "draft" | "sent" | "accepted" | "declined";
export type InvoiceStatus = "draft" | "sent" | "paid";
export type EffectiveQuoteStatus = QuoteStatus | "expired";
export type EffectiveInvoiceStatus = InvoiceStatus | "overdue";

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface Client {
  id: string;
  workspaceId: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
}

export interface Quote {
  id: string;
  workspaceId: string;
  number: string;
  clientId: string;
  issueDate: string;
  expiryDate: string;
  status: QuoteStatus;
  items: LineItem[];
  taxRate: number;
  notes: string;
  terms: string;
  invoiceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  workspaceId: string;
  number: string;
  clientId: string;
  quoteId: string | null;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  items: LineItem[];
  taxRate: number;
  notes: string;
  terms: string;
  paidAt: string | null;
  lastReminderAt: string | null;
  stripePaymentIntentId: string | null;
  payToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  businessName: string;
  email: string;
  phone: string;
  address: string;
  currency: string;
  defaultTaxRate: number;
  quotePrefix: string;
  invoicePrefix: string;
  nextQuoteNumber: number;
  nextInvoiceNumber: number;
  paymentTermsDays: number;
  defaultNotes: string;
  defaultTerms: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface Session {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  settings: Settings;
  planId: string;
  subscriptionStatus: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  createdAt: string;
}

export interface Plan {
  slug: string;
  name: string;
  priceCents: number;
  clientLimit: number | null;
  documentLimit: number | null;
  stripePriceId: string | null;
  sortOrder: number;
}

export const DEMO_EMAIL = "demo@quotedeck.app";
export const DEMO_PASSWORD = "demo1234";

const DEFAULT_TERMS =
  "Payment is due within 14 days of the invoice date. Work is scheduled after the quote is accepted. Prices are valid for 30 days.";

export function defaultSettings(
  businessName: string,
  email: string
): Settings {
  return {
    businessName,
    email,
    phone: "",
    address: "",
    currency: "USD",
    defaultTaxRate: 0,
    quotePrefix: "Q-",
    invoicePrefix: "INV-",
    nextQuoteNumber: 1001,
    nextInvoiceNumber: 2001,
    paymentTermsDays: 14,
    defaultNotes: "Thank you for your business!",
    defaultTerms: DEFAULT_TERMS,
  };
}

/* ------------------------------ Database access ----------------------------- */

// Return timestamps as ISO strings and numbers as JS numbers.
types.setTypeParser(1184, (value) => new Date(value).toISOString());
types.setTypeParser(1114, (value) =>
  new Date(`${value.replace(" ", "T")}Z`).toISOString()
);
types.setTypeParser(1700, (value) => Number(value));

let pool: Pool | null = null;

// Hosted Postgres (Render, Supabase, Neon) needs SSL. Local Postgres usually does not.
function needsSsl(url: string): boolean {
  if (/[?&]sslmode=disable/i.test(url)) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return !(
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]"
    );
  } catch {
    return /[?&]sslmode=(require|verify-ca|verify-full|prefer)/i.test(url);
  }
}

function getPool(): Pool {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Put your Postgres connection string in .env.local."
    );
  }
  pool = new Pool({
    connectionString: url,
    ssl: needsSsl(url) ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 30000,
  });
  pool.on("error", (err) => {
    console.error("Postgres pool error:", err.message);
  });
  return pool;
}

export async function query<T extends object = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query(sql, params);
  return result.rows as T[];
}

async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

const USER_COLUMNS = `id, name, email, password_hash AS "passwordHash", created_at AS "createdAt"`;
const WORKSPACE_COLUMNS = `id, owner_id AS "ownerId", name, settings, plan_id AS "planId", subscription_status AS "subscriptionStatus", stripe_customer_id AS "stripeCustomerId", stripe_subscription_id AS "stripeSubscriptionId", current_period_end AS "currentPeriodEnd", cancel_at_period_end AS "cancelAtPeriodEnd", created_at AS "createdAt"`;
const SESSION_COLUMNS = `id, user_id AS "userId", created_at AS "createdAt", expires_at AS "expiresAt"`;
const CLIENT_COLUMNS = `id, workspace_id AS "workspaceId", name, company, email, phone, address, created_at AS "createdAt"`;
const QUOTE_COLUMNS = `id, workspace_id AS "workspaceId", number, client_id AS "clientId", issue_date AS "issueDate", expiry_date AS "expiryDate", status, items, tax_rate AS "taxRate", notes, terms, invoice_id AS "invoiceId", created_at AS "createdAt", updated_at AS "updatedAt"`;
const INVOICE_COLUMNS = `id, workspace_id AS "workspaceId", number, client_id AS "clientId", quote_id AS "quoteId", issue_date AS "issueDate", due_date AS "dueDate", status, items, tax_rate AS "taxRate", notes, terms, paid_at AS "paidAt", last_reminder_at AS "lastReminderAt", stripe_payment_intent_id AS "stripePaymentIntentId", pay_token AS "payToken", created_at AS "createdAt", updated_at AS "updatedAt"`;

/* ----------------------------- Users and sessions ---------------------------- */

export async function findUserByEmail(email: string): Promise<User | null> {
  const rows = await query<User>(
    `SELECT ${USER_COLUMNS} FROM users WHERE email = $1`,
    [email]
  );
  return rows[0] ?? null;
}

export async function createUserWithWorkspace(
  user: User,
  workspace: Workspace
): Promise<void> {
  await withTx(async (client) => {
    await client.query(
      `INSERT INTO users (id, name, email, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, user.name, user.email, user.passwordHash, user.createdAt]
    );
    await client.query(
      `INSERT INTO workspaces (id, owner_id, name, settings, created_at)
       VALUES ($1, $2, $3, $4::jsonb, $5)`,
      [
        workspace.id,
        workspace.ownerId,
        workspace.name,
        JSON.stringify(workspace.settings),
        workspace.createdAt,
      ]
    );
  });
}

export async function createSessionRow(session: Session): Promise<void> {
  await query(`DELETE FROM sessions WHERE expires_at <= now()`);
  await query(
    `INSERT INTO sessions (id, user_id, created_at, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [session.id, session.userId, session.createdAt, session.expiresAt]
  );
}

export async function deleteSessionRow(id: string): Promise<void> {
  await query(`DELETE FROM sessions WHERE id = $1`, [id]);
}

/* ----------------------------- Password resets ----------------------------- */

export interface PasswordReset {
  id: string;
  userId: string;
  expiresAt: string;
  usedAt: string | null;
}

/** Stores a new reset link hash and drops older unused links of the user. */
export async function createPasswordReset(reset: {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}): Promise<void> {
  await query(`DELETE FROM password_resets WHERE expires_at <= now()`);
  await query(
    `DELETE FROM password_resets WHERE user_id = $1 AND used_at IS NULL`,
    [reset.userId]
  );
  await query(
    `INSERT INTO password_resets (id, user_id, created_at, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [reset.id, reset.userId, reset.createdAt, reset.expiresAt]
  );
}

export async function findPasswordReset(
  id: string
): Promise<PasswordReset | null> {
  const rows = await query<PasswordReset>(
    `SELECT id, user_id AS "userId", expires_at AS "expiresAt", used_at AS "usedAt"
     FROM password_resets WHERE id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

/**
 * Uses a reset link once: sets the new password and signs the user out
 * everywhere. Returns false when the link is missing, used or expired.
 */
export async function consumePasswordReset(
  id: string,
  passwordHash: string
): Promise<boolean> {
  return withTx(async (client) => {
    const result = await client.query<{ userId: string }>(
      `UPDATE password_resets SET used_at = now()
       WHERE id = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING user_id AS "userId"`,
      [id]
    );
    const row = result.rows[0];
    if (!row) return false;
    await client.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [
      row.userId,
      passwordHash,
    ]);
    await client.query(`DELETE FROM sessions WHERE user_id = $1`, [row.userId]);
    return true;
  });
}

export async function findAuthBySession(
  sessionId: string
): Promise<{ user: User; workspace: Workspace } | null> {
  const sessions = await query<{ userId: string }>(
    `SELECT user_id AS "userId" FROM sessions
     WHERE id = $1 AND expires_at > now()`,
    [sessionId]
  );
  if (!sessions[0]) return null;

  const users = await query<User>(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [sessions[0].userId]
  );
  if (!users[0]) return null;

  const workspaces = await query<Workspace>(
    `SELECT ${WORKSPACE_COLUMNS} FROM workspaces WHERE owner_id = $1`,
    [users[0].id]
  );
  if (!workspaces[0]) return null;

  return { user: users[0], workspace: workspaces[0] };
}

/* ------------------------------- Workspace data ------------------------------ */

export interface WorkspaceDataCore {
  settings: Settings;
  clients: Client[];
  quotes: Quote[];
  invoices: Invoice[];
}

/** Load all rows of one workspace. Every query is limited to this workspace. */
export async function getWorkspaceData(
  workspaceId: string
): Promise<WorkspaceDataCore> {
  const [workspaces, clients, quotes, invoices] = await Promise.all([
    query<{ settings: Settings }>(
      `SELECT settings FROM workspaces WHERE id = $1`,
      [workspaceId]
    ),
    query<Client>(
      `SELECT ${CLIENT_COLUMNS} FROM clients
       WHERE workspace_id = $1 ORDER BY created_at, id`,
      [workspaceId]
    ),
    query<Quote>(
      `SELECT ${QUOTE_COLUMNS} FROM quotes
       WHERE workspace_id = $1 ORDER BY created_at, id`,
      [workspaceId]
    ),
    query<Invoice>(
      `SELECT ${INVOICE_COLUMNS} FROM invoices
       WHERE workspace_id = $1 ORDER BY created_at, id`,
      [workspaceId]
    ),
  ]);
  if (!workspaces[0]) throw new Error("Workspace not found");
  return {
    settings: workspaces[0].settings,
    clients,
    quotes,
    invoices,
  };
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  name: string,
  settings: Settings
): Promise<void> {
  await query(
    `UPDATE workspaces SET name = $2, settings = $3::jsonb WHERE id = $1`,
    [workspaceId, name, JSON.stringify(settings)]
  );
}

/* ---------------------------------- Clients --------------------------------- */

export interface ClientInput {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

export async function getClient(
  workspaceId: string,
  id: string
): Promise<Client | null> {
  const rows = await query<Client>(
    `SELECT ${CLIENT_COLUMNS} FROM clients
     WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId]
  );
  return rows[0] ?? null;
}

export async function insertClient(
  workspaceId: string,
  data: ClientInput
): Promise<string> {
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO clients (id, workspace_id, name, company, email, phone, address, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      id,
      workspaceId,
      data.name,
      data.company,
      data.email,
      data.phone,
      data.address,
      new Date().toISOString(),
    ]
  );
  return id;
}

export async function updateClient(
  workspaceId: string,
  id: string,
  data: ClientInput
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE clients
     SET name = $3, company = $4, email = $5, phone = $6, address = $7
     WHERE id = $1 AND workspace_id = $2
     RETURNING id`,
    [id, workspaceId, data.name, data.company, data.email, data.phone, data.address]
  );
  return rows.length > 0;
}

export async function clientInUse(
  workspaceId: string,
  id: string
): Promise<boolean> {
  const rows = await query<{ used: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM quotes WHERE workspace_id = $1 AND client_id = $2
     ) OR EXISTS (
       SELECT 1 FROM invoices WHERE workspace_id = $1 AND client_id = $2
     ) AS used`,
    [workspaceId, id]
  );
  return rows[0]?.used === true;
}

export async function deleteClientRow(
  workspaceId: string,
  id: string
): Promise<void> {
  await query(`DELETE FROM clients WHERE id = $1 AND workspace_id = $2`, [
    id,
    workspaceId,
  ]);
}

/* ---------------------------------- Quotes ---------------------------------- */

export interface QuoteInput {
  clientId: string;
  issueDate: string;
  expiryDate: string;
  items: LineItem[];
  taxRate: number;
  notes: string;
  terms: string;
}

export async function getQuote(
  workspaceId: string,
  id: string
): Promise<Quote | null> {
  const rows = await query<Quote>(
    `SELECT ${QUOTE_COLUMNS} FROM quotes
     WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId]
  );
  return rows[0] ?? null;
}

/** Take the next quote number from the workspace settings. */
async function nextNumber(
  client: PoolClient,
  workspaceId: string,
  key: "nextQuoteNumber" | "nextInvoiceNumber"
): Promise<{ n: number; prefix: string }> {
  const prefixKey = key === "nextQuoteNumber" ? "quotePrefix" : "invoicePrefix";
  const result = await client.query(
    `UPDATE workspaces
     SET settings = jsonb_set(
       settings,
       '{${key}}',
       to_jsonb(((settings->>'${key}')::int) + 1)
     )
     WHERE id = $1
     RETURNING ((settings->>'${key}')::int - 1) AS n,
               settings->>'${prefixKey}' AS prefix`,
    [workspaceId]
  );
  const row = result.rows[0] as { n: number; prefix: string } | undefined;
  if (!row) throw new Error("Workspace not found");
  return { n: Number(row.n), prefix: row.prefix };
}

export async function insertQuote(
  workspaceId: string,
  data: QuoteInput
): Promise<Quote> {
  return withTx(async (client) => {
    const { n, prefix } = await nextNumber(
      client,
      workspaceId,
      "nextQuoteNumber"
    );
    const number = `${prefix}${String(n).padStart(4, "0")}`;
    const result = await client.query(
      `INSERT INTO quotes
         (id, workspace_id, number, client_id, issue_date, expiry_date, status,
          items, tax_rate, notes, terms, invoice_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7::jsonb, $8, $9, $10, NULL)
       RETURNING ${QUOTE_COLUMNS}`,
      [
        crypto.randomUUID(),
        workspaceId,
        number,
        data.clientId,
        data.issueDate,
        data.expiryDate,
        JSON.stringify(data.items),
        data.taxRate,
        data.notes,
        data.terms,
      ]
    );
    return result.rows[0] as Quote;
  });
}

export async function updateQuote(
  workspaceId: string,
  id: string,
  data: QuoteInput
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE quotes
     SET client_id = $3, issue_date = $4, expiry_date = $5, items = $6::jsonb,
         tax_rate = $7, notes = $8, terms = $9, updated_at = now()
     WHERE id = $1 AND workspace_id = $2 AND invoice_id IS NULL
     RETURNING id`,
    [
      id,
      workspaceId,
      data.clientId,
      data.issueDate,
      data.expiryDate,
      JSON.stringify(data.items),
      data.taxRate,
      data.notes,
      data.terms,
    ]
  );
  return rows.length > 0;
}

export async function updateQuoteStatus(
  workspaceId: string,
  id: string,
  status: QuoteStatus
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE quotes SET status = $3, updated_at = now()
     WHERE id = $1 AND workspace_id = $2
     RETURNING id`,
    [id, workspaceId, status]
  );
  return rows.length > 0;
}

export async function deleteQuoteRow(
  workspaceId: string,
  id: string
): Promise<void> {
  await query(`DELETE FROM quotes WHERE id = $1 AND workspace_id = $2`, [
    id,
    workspaceId,
  ]);
}

export type ConvertResult =
  | { status: "missing" }
  | { status: "existing"; invoiceId: string }
  | { status: "created"; invoiceId: string };

/** Create a draft invoice from an accepted quote, in one transaction. */
export async function convertQuote(
  workspaceId: string,
  quoteId: string
): Promise<ConvertResult> {
  return withTx(async (client) => {
    const quoteResult = await client.query(
      `SELECT ${QUOTE_COLUMNS} FROM quotes
       WHERE id = $1 AND workspace_id = $2
       FOR UPDATE`,
      [quoteId, workspaceId]
    );
    const quote = quoteResult.rows[0] as Quote | undefined;
    if (!quote) return { status: "missing" };

    if (quote.invoiceId) {
      const existing = await client.query(
        `SELECT id FROM invoices WHERE id = $1 AND workspace_id = $2`,
        [quote.invoiceId, workspaceId]
      );
      const found = existing.rows[0] as { id: string } | undefined;
      if (found) return { status: "existing", invoiceId: found.id };
    }

    const wsResult = await client.query(
      `SELECT settings FROM workspaces WHERE id = $1 FOR UPDATE`,
      [workspaceId]
    );
    const ws = wsResult.rows[0] as { settings: Settings } | undefined;
    if (!ws) throw new Error("Workspace not found");

    const n = ws.settings.nextInvoiceNumber;
    const updatedSettings: Settings = {
      ...ws.settings,
      nextInvoiceNumber: n + 1,
    };
    await client.query(
      `UPDATE workspaces SET settings = $2::jsonb WHERE id = $1`,
      [workspaceId, JSON.stringify(updatedSettings)]
    );

    const invoiceId = crypto.randomUUID();
    const issueDate = todayISO();
    const items = quote.items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
    }));

    await client.query(
      `INSERT INTO invoices
         (id, workspace_id, number, client_id, quote_id, issue_date, due_date,
          status, items, tax_rate, notes, terms, paid_at, last_reminder_at, pay_token)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft', $8::jsonb, $9, $10, $11, NULL, NULL, $12)`,
      [
        invoiceId,
        workspaceId,
        `${updatedSettings.invoicePrefix}${String(n).padStart(4, "0")}`,
        quote.clientId,
        quote.id,
        issueDate,
        addDays(issueDate, updatedSettings.paymentTermsDays),
        JSON.stringify(items),
        quote.taxRate,
        quote.notes,
        quote.terms,
        crypto.randomBytes(16).toString("hex"),
      ]
    );

    await client.query(
      `UPDATE quotes
       SET status = 'accepted', invoice_id = $3, updated_at = now()
       WHERE id = $1 AND workspace_id = $2`,
      [quote.id, workspaceId, invoiceId]
    );

    return { status: "created", invoiceId };
  });
}

/* --------------------------------- Invoices --------------------------------- */

export interface InvoiceInput {
  clientId: string;
  issueDate: string;
  dueDate: string;
  items: LineItem[];
  taxRate: number;
  notes: string;
  terms: string;
}

export async function getInvoice(
  workspaceId: string,
  id: string
): Promise<Invoice | null> {
  const rows = await query<Invoice>(
    `SELECT ${INVOICE_COLUMNS} FROM invoices
     WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId]
  );
  return rows[0] ?? null;
}

export async function insertInvoice(
  workspaceId: string,
  data: InvoiceInput
): Promise<Invoice> {
  return withTx(async (client) => {
    const { n, prefix } = await nextNumber(
      client,
      workspaceId,
      "nextInvoiceNumber"
    );
    const number = `${prefix}${String(n).padStart(4, "0")}`;
    const result = await client.query(
      `INSERT INTO invoices
         (id, workspace_id, number, client_id, quote_id, issue_date, due_date,
          status, items, tax_rate, notes, terms, paid_at, last_reminder_at, pay_token)
       VALUES ($1, $2, $3, $4, NULL, $5, $6, 'draft', $7::jsonb, $8, $9, $10, NULL, NULL, $11)
       RETURNING ${INVOICE_COLUMNS}`,
      [
        crypto.randomUUID(),
        workspaceId,
        number,
        data.clientId,
        data.issueDate,
        data.dueDate,
        JSON.stringify(data.items),
        data.taxRate,
        data.notes,
        data.terms,
        crypto.randomBytes(16).toString("hex"),
      ]
    );
    return result.rows[0] as Invoice;
  });
}

export async function updateInvoiceDraft(
  workspaceId: string,
  id: string,
  data: InvoiceInput
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE invoices
     SET client_id = $3, issue_date = $4, due_date = $5, items = $6::jsonb,
         tax_rate = $7, notes = $8, terms = $9, updated_at = now()
     WHERE id = $1 AND workspace_id = $2 AND status = 'draft'
     RETURNING id`,
    [
      id,
      workspaceId,
      data.clientId,
      data.issueDate,
      data.dueDate,
      JSON.stringify(data.items),
      data.taxRate,
      data.notes,
      data.terms,
    ]
  );
  return rows.length > 0;
}

export async function updateInvoiceStatus(
  workspaceId: string,
  id: string,
  status: InvoiceStatus,
  paidAt: string | null
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE invoices
     SET status = $3, paid_at = $4, updated_at = now()
     WHERE id = $1 AND workspace_id = $2
     RETURNING id`,
    [id, workspaceId, status, paidAt]
  );
  return rows.length > 0;
}

/** Marks a sent invoice paid after Stripe confirms the payment. */
export async function markInvoicePaidByStripe(
  workspaceId: string,
  id: string,
  paymentIntentId: string | null,
  paidAt: string
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE invoices
     SET status = 'paid', paid_at = COALESCE(paid_at, $4),
         stripe_payment_intent_id = $3, updated_at = now()
     WHERE id = $1 AND workspace_id = $2 AND status = 'sent'
     RETURNING id`,
    [id, workspaceId, paymentIntentId, paidAt]
  );
  return rows.length > 0;
}

export async function updateInvoiceReminder(
  workspaceId: string,
  id: string
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE invoices SET last_reminder_at = now()
     WHERE id = $1 AND workspace_id = $2
     RETURNING id`,
    [id, workspaceId]
  );
  return rows.length > 0;
}

export async function deleteInvoiceRow(
  workspaceId: string,
  id: string
): Promise<void> {
  await query(`DELETE FROM invoices WHERE id = $1 AND workspace_id = $2`, [
    id,
    workspaceId,
  ]);
}

export interface PublicInvoice {
  invoice: Invoice;
  settings: Settings;
  client: Client | null;
}

/** Finds a non-draft invoice by its secret pay-link token. */
export async function getPublicInvoice(
  token: string
): Promise<PublicInvoice | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const invoices = await query<Invoice>(
    `SELECT ${INVOICE_COLUMNS} FROM invoices
     WHERE pay_token = $1 AND status <> 'draft'`,
    [token]
  );
  const invoice = invoices[0];
  if (!invoice) return null;

  const workspaces = await query<{ settings: Settings }>(
    `SELECT settings FROM workspaces WHERE id = $1`,
    [invoice.workspaceId]
  );
  if (!workspaces[0]) return null;

  const clients = await query<Client>(
    `SELECT ${CLIENT_COLUMNS} FROM clients
     WHERE id = $1 AND workspace_id = $2`,
    [invoice.clientId, invoice.workspaceId]
  );
  return {
    invoice,
    settings: workspaces[0].settings,
    client: clients[0] ?? null,
  };
}

/* ---------------------------------- Billing --------------------------------- */

const PLAN_COLUMNS = `slug, name, price_cents AS "priceCents", client_limit AS "clientLimit", document_limit AS "documentLimit", stripe_price_id AS "stripePriceId", sort_order AS "sortOrder"`;

export async function listPlans(): Promise<Plan[]> {
  return query<Plan>(
    `SELECT ${PLAN_COLUMNS} FROM plans ORDER BY sort_order, price_cents`
  );
}

export async function getPlan(slug: string): Promise<Plan | null> {
  const rows = await query<Plan>(
    `SELECT ${PLAN_COLUMNS} FROM plans WHERE slug = $1`,
    [slug]
  );
  return rows[0] ?? null;
}

export async function getPlanByStripePrice(
  priceId: string
): Promise<Plan | null> {
  const rows = await query<Plan>(
    `SELECT ${PLAN_COLUMNS} FROM plans WHERE stripe_price_id = $1`,
    [priceId]
  );
  return rows[0] ?? null;
}

export async function getUsage(
  workspaceId: string
): Promise<{ clients: number; documents: number }> {
  const rows = await query<{ clients: number; documents: number }>(
    `SELECT
       (SELECT count(*)::int FROM clients WHERE workspace_id = $1) AS clients,
       (SELECT count(*)::int FROM quotes
          WHERE workspace_id = $1 AND created_at >= date_trunc('month', now()))
       + (SELECT count(*)::int FROM invoices
          WHERE workspace_id = $1 AND created_at >= date_trunc('month', now())) AS documents`,
    [workspaceId]
  );
  return rows[0] ?? { clients: 0, documents: 0 };
}

export interface BillingPatch {
  planId?: string;
  subscriptionStatus?: string;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
}

export async function updateWorkspaceBilling(
  workspaceId: string,
  patch: BillingPatch
): Promise<Workspace | null> {
  const sets: string[] = [];
  const params: unknown[] = [workspaceId];
  const add = (column: string, value: unknown) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };
  if (patch.planId !== undefined) add("plan_id", patch.planId);
  if (patch.subscriptionStatus !== undefined) {
    add("subscription_status", patch.subscriptionStatus);
  }
  if (patch.stripeCustomerId !== undefined) {
    add("stripe_customer_id", patch.stripeCustomerId);
  }
  if (patch.stripeSubscriptionId !== undefined) {
    add("stripe_subscription_id", patch.stripeSubscriptionId);
  }
  if (patch.currentPeriodEnd !== undefined) {
    add("current_period_end", patch.currentPeriodEnd);
  }
  if (patch.cancelAtPeriodEnd !== undefined) {
    add("cancel_at_period_end", patch.cancelAtPeriodEnd);
  }
  if (sets.length === 0) return null;
  const rows = await query<Workspace>(
    `UPDATE workspaces SET ${sets.join(", ")} WHERE id = $1 RETURNING ${WORKSPACE_COLUMNS}`,
    params
  );
  return rows[0] ?? null;
}

export async function findWorkspaceByStripeCustomer(
  customerId: string
): Promise<Workspace | null> {
  const rows = await query<Workspace>(
    `SELECT ${WORKSPACE_COLUMNS} FROM workspaces WHERE stripe_customer_id = $1`,
    [customerId]
  );
  return rows[0] ?? null;
}

export async function findWorkspaceByStripeSubscription(
  subscriptionId: string
): Promise<Workspace | null> {
  const rows = await query<Workspace>(
    `SELECT ${WORKSPACE_COLUMNS} FROM workspaces WHERE stripe_subscription_id = $1`,
    [subscriptionId]
  );
  return rows[0] ?? null;
}
