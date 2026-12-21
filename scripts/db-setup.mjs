#!/usr/bin/env node
// Create the Postgres tables. If the database has no users yet, copy the data
// from data/db.json into it. If that file does not exist, add the demo workspace.
//
// Usage: npm run db:setup
// Needs DATABASE_URL in the environment or in .env.local.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

for (const name of [".env.local", ".env"]) {
  const file = path.join(ROOT, name);
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error(
    "DATABASE_URL is not set. Put your Postgres connection string in .env.local, then run npm run db:setup again."
  );
  process.exit(1);
}

// Hosted Postgres (Render, Supabase, Neon) needs SSL. Local Postgres usually does not.
function needsSsl(url) {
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

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: needsSsl(DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function shift(base, days) {
  const [y, m, d] = base.split("-").map(Number);
  return isoDate(new Date(Date.UTC(y, m - 1, d + days)));
}

function line(description, quantity, rate) {
  return { id: crypto.randomUUID(), description, quantity, rate };
}

/* ------------------------------ Demo workspace ------------------------------ */

function seedDemo() {
  const ws = "ws-demo";
  const t = isoDate(new Date());
  const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
  const on = (days) => shift(t, days);
  const now = new Date().toISOString();
  const terms =
    "Payment is due within 14 days of the invoice date. Work is scheduled after the quote is accepted. Prices are valid for 30 days.";

  const settings = {
    businessName: "Marlow & Sons Electrical",
    email: "office@marlowandsons.example",
    phone: "(512) 555-0142",
    address: "2207 South Congress Ave\nAustin, TX 78704",
    currency: "USD",
    defaultTaxRate: 8.25,
    quotePrefix: "Q-",
    invoicePrefix: "INV-",
    nextQuoteNumber: 1043,
    nextInvoiceNumber: 2032,
    paymentTermsDays: 14,
    defaultNotes: "Thank you for your business!",
    defaultTerms: terms,
  };

  const clients = [
    {
      id: "cl-1",
      workspaceId: ws,
      name: "Maya Chen",
      company: "Chen Dental Studio",
      email: "maya@chendental.example",
      phone: "(512) 555-0133",
      address: "88 Cedar Street\nAustin, TX 78701",
      createdAt: ago(60),
    },
    {
      id: "cl-2",
      workspaceId: ws,
      name: "Daniel Okafor",
      company: "Okafor Property Group",
      email: "daniel@okaforgroup.example",
      phone: "(512) 555-0177",
      address: "500 Congress Ave, Suite 300\nAustin, TX 78701",
      createdAt: ago(55),
    },
    {
      id: "cl-3",
      workspaceId: ws,
      name: "Priya Raman",
      company: "Bloom Café",
      email: "priya@bloomcafe.example",
      phone: "(512) 555-0190",
      address: "41 Elm Row\nAustin, TX 78702",
      createdAt: ago(48),
    },
    {
      id: "cl-4",
      workspaceId: ws,
      name: "Tom Becker",
      company: "Becker & Lowe Architects",
      email: "tom@beckerlowe.example",
      phone: "(512) 555-0122",
      address: "12 River Walk\nAustin, TX 78701",
      createdAt: ago(40),
    },
    {
      id: "cl-5",
      workspaceId: ws,
      name: "Grace Lin",
      company: "",
      email: "grace.lin@example.com",
      phone: "(512) 555-0166",
      address: "7 Oak Hollow\nRound Rock, TX 78664",
      createdAt: ago(12),
    },
  ];

  const bloomItems = [
    line("Install 12 recessed LED ceiling lights", 12, 145),
    line("Dimmer switches and wiring", 6, 68),
    line("Remove and dispose of old fixtures", 1, 180),
  ];

  const quotes = [
    {
      id: "q-1",
      workspaceId: ws,
      number: "Q-1039",
      clientId: "cl-1",
      issueDate: on(-34),
      expiryDate: on(-4),
      status: "declined",
      items: [
        line("Full panel upgrade to 200A service", 1, 3850),
        line("Permit filing fee", 1, 145),
      ],
      taxRate: 8.25,
      notes: "Thank you for the opportunity to quote this work.",
      terms,
      invoiceId: null,
      createdAt: ago(34),
      updatedAt: ago(12),
    },
    {
      id: "q-2",
      workspaceId: ws,
      number: "Q-1040",
      clientId: "cl-3",
      issueDate: on(-22),
      expiryDate: on(8),
      status: "accepted",
      items: bloomItems,
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      invoiceId: "inv-1",
      createdAt: ago(22),
      updatedAt: ago(18),
    },
    {
      id: "q-3",
      workspaceId: ws,
      number: "Q-1041",
      clientId: "cl-4",
      issueDate: on(-3),
      expiryDate: on(10),
      status: "sent",
      items: [
        line("Level 2 EV charger installation (Tesla Wall Connector)", 2, 980),
        line("60A dedicated circuit run (35 ft)", 1, 540),
        line("Permit and inspection coordination", 1, 120),
      ],
      taxRate: 8.25,
      notes:
        "Installation takes one day per charger. We will confirm the date once accepted.",
      terms,
      invoiceId: null,
      createdAt: ago(3),
      updatedAt: ago(3),
    },
    {
      id: "q-4",
      workspaceId: ws,
      number: "Q-1042",
      clientId: "cl-1",
      issueDate: on(0),
      expiryDate: on(30),
      status: "draft",
      items: [
        line("Waiting room lighting redesign – labor", 16, 95),
        line("LED panels (2x4)", 8, 132),
      ],
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      invoiceId: null,
      createdAt: ago(0),
      updatedAt: ago(0),
    },
  ];

  const invoices = [
    {
      id: "inv-1",
      workspaceId: ws,
      number: "INV-2027",
      clientId: "cl-3",
      quoteId: "q-2",
      issueDate: on(-16),
      dueDate: on(-2),
      status: "paid",
      items: bloomItems.map((i) => ({ ...i })),
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      paidAt: on(-1),
      lastReminderAt: null,
      createdAt: ago(16),
      updatedAt: ago(1),
    },
    {
      id: "inv-2",
      workspaceId: ws,
      number: "INV-2028",
      clientId: "cl-4",
      quoteId: null,
      issueDate: on(-9),
      dueDate: on(5),
      status: "sent",
      items: [
        line("Panel inspection and load calculation", 1, 260),
        line("Replace two double-pole breakers", 2, 135),
      ],
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      paidAt: null,
      lastReminderAt: null,
      createdAt: ago(9),
      updatedAt: ago(9),
    },
    {
      id: "inv-3",
      workspaceId: ws,
      number: "INV-2029",
      clientId: "cl-2",
      quoteId: null,
      issueDate: on(-25),
      dueDate: on(-11),
      status: "sent",
      items: [
        line("After-hours emergency lighting repair – Suite 300", 1, 640),
        line("Replacement emergency ballasts", 3, 115),
        line("Site safety review", 1, 190),
      ],
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      paidAt: null,
      lastReminderAt: ago(4),
      createdAt: ago(25),
      updatedAt: ago(4),
    },
    {
      id: "inv-4",
      workspaceId: ws,
      number: "INV-2030",
      clientId: "cl-1",
      quoteId: null,
      issueDate: on(-2),
      dueDate: on(12),
      status: "sent",
      items: [
        line("Annual safety inspection – 3 units", 3, 120),
        line("GFCI outlet replacement", 4, 58),
      ],
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      paidAt: null,
      lastReminderAt: null,
      createdAt: ago(2),
      updatedAt: ago(2),
    },
    {
      id: "inv-5",
      workspaceId: ws,
      number: "INV-2031",
      clientId: "cl-5",
      quoteId: null,
      issueDate: on(0),
      dueDate: on(14),
      status: "draft",
      items: [
        line("Kitchen circuit addition", 1, 820),
        line("GFCI outlets", 2, 62),
      ],
      taxRate: 8.25,
      notes: "Thank you for your business!",
      terms,
      paidAt: null,
      lastReminderAt: null,
      createdAt: ago(0),
      updatedAt: ago(0),
    },
  ];

  return {
    users: [
      {
        id: "u-demo",
        name: "Sam Marlow",
        email: "demo@quotedeck.app",
        passwordHash: hashPassword("demo1234"),
        createdAt: now,
      },
    ],
    sessions: [],
    workspaces: [
      {
        id: ws,
        ownerId: "u-demo",
        name: settings.businessName,
        settings,
        createdAt: now,
      },
    ],
    clients,
    quotes,
    invoices,
  };
}

/* ---------------------------------- Import ---------------------------------- */

async function insertAll(client, data) {
  for (const u of data.users ?? []) {
    await client.query(
      `INSERT INTO users (id, name, email, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [u.id, u.name, u.email, u.passwordHash, u.createdAt]
    );
  }

  for (const w of data.workspaces ?? []) {
    await client.query(
      `INSERT INTO workspaces (id, owner_id, name, settings, created_at)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (id) DO NOTHING`,
      [w.id, w.ownerId, w.name, JSON.stringify(w.settings), w.createdAt]
    );
  }

  for (const c of data.clients ?? []) {
    await client.query(
      `INSERT INTO clients
         (id, workspace_id, name, company, email, phone, address, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [
        c.id,
        c.workspaceId,
        c.name,
        c.company ?? "",
        c.email ?? "",
        c.phone ?? "",
        c.address ?? "",
        c.createdAt ?? new Date().toISOString(),
      ]
    );
  }

  for (const q of data.quotes ?? []) {
    await client.query(
      `INSERT INTO quotes
         (id, workspace_id, number, client_id, issue_date, expiry_date, status,
          items, tax_rate, notes, terms, invoice_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (id) DO NOTHING`,
      [
        q.id,
        q.workspaceId,
        q.number,
        q.clientId,
        q.issueDate,
        q.expiryDate,
        q.status,
        JSON.stringify(q.items ?? []),
        q.taxRate ?? 0,
        q.notes ?? "",
        q.terms ?? "",
        q.invoiceId ?? null,
        q.createdAt ?? new Date().toISOString(),
        q.updatedAt ?? q.createdAt ?? new Date().toISOString(),
      ]
    );
  }

  for (const i of data.invoices ?? []) {
    await client.query(
      `INSERT INTO invoices
         (id, workspace_id, number, client_id, quote_id, issue_date, due_date,
          status, items, tax_rate, notes, terms, paid_at, last_reminder_at,
          created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16)
       ON CONFLICT (id) DO NOTHING`,
      [
        i.id,
        i.workspaceId,
        i.number,
        i.clientId,
        i.quoteId ?? null,
        i.issueDate,
        i.dueDate,
        i.status,
        JSON.stringify(i.items ?? []),
        i.taxRate ?? 0,
        i.notes ?? "",
        i.terms ?? "",
        i.paidAt ?? null,
        i.lastReminderAt ?? null,
        i.createdAt ?? new Date().toISOString(),
        i.updatedAt ?? i.createdAt ?? new Date().toISOString(),
      ]
    );
  }

  for (const s of data.sessions ?? []) {
    await client.query(
      `INSERT INTO sessions (id, user_id, created_at, expires_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [
        s.id,
        s.userId,
        s.createdAt ?? new Date().toISOString(),
        s.expiresAt ?? new Date(Date.now() + 30 * 86400000).toISOString(),
      ]
    );
  }
}

/* ----------------------------------- Plans ---------------------------------- */

// Monthly plans. Limits are null when the plan has no limit.
const PLANS = [
  {
    slug: "starter",
    name: "Starter",
    price_cents: 0,
    client_limit: 10,
    document_limit: 30,
    sort_order: 1,
  },
  {
    slug: "pro",
    name: "Pro",
    price_cents: 1900,
    client_limit: 100,
    document_limit: 300,
    sort_order: 2,
  },
  {
    slug: "business",
    name: "Business",
    price_cents: 4900,
    client_limit: null,
    document_limit: null,
    sort_order: 3,
  },
];

async function ensurePlans() {
  for (const p of PLANS) {
    // Keep the Stripe price ID that billing:setup stored.
    await pool.query(
      `INSERT INTO plans
         (slug, name, price_cents, client_limit, document_limit, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         price_cents = EXCLUDED.price_cents,
         client_limit = EXCLUDED.client_limit,
         document_limit = EXCLUDED.document_limit,
         sort_order = EXCLUDED.sort_order`,
      [
        p.slug,
        p.name,
        p.price_cents,
        p.client_limit,
        p.document_limit,
        p.sort_order,
      ]
    );
  }
}

/* ----------------------------------- Main ----------------------------------- */

async function main() {
  const schema = fs.readFileSync(path.join(ROOT, "lib", "schema.sql"), "utf8");
  await pool.query(schema);
  await ensurePlans();

  const existing = await pool.query("SELECT count(*)::int AS n FROM users");
  let action = "already set up, nothing imported";

  if (existing.rows[0].n === 0) {
    const dbFile = path.join(ROOT, "data", "db.json");
    let data;
    let source;
    if (fs.existsSync(dbFile)) {
      data = JSON.parse(fs.readFileSync(dbFile, "utf8"));
      source = "data/db.json";
    } else {
      data = seedDemo();
      source = "the demo workspace";
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await insertAll(client, data);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    action = `imported from ${source}`;
  }

  const counts = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM users) AS users,
       (SELECT count(*)::int FROM sessions) AS sessions,
       (SELECT count(*)::int FROM workspaces) AS workspaces,
       (SELECT count(*)::int FROM clients) AS clients,
       (SELECT count(*)::int FROM quotes) AS quotes,
       (SELECT count(*)::int FROM invoices) AS invoices,
       (SELECT count(*)::int FROM plans) AS plans`
  );

  console.log(`Database ready: ${action}.`);
  console.log(JSON.stringify(counts.rows[0]));
}

main()
  .catch((err) => {
    console.error("Database setup failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
