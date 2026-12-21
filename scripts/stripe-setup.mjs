#!/usr/bin/env node
// Create the monthly Stripe prices for the paid plans and save their IDs in
// the plans table. Safe to run again: it reuses prices with the same lookup key.
//
// Usage: npm run billing:setup
// Needs STRIPE_SECRET_KEY and DATABASE_URL in the environment or in .env.local.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import Stripe from "stripe";

const { Pool } = pg;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

for (const name of [".env.local", ".env"]) {
  const file = path.join(ROOT, name);
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const DATABASE_URL = process.env.DATABASE_URL;
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;

if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run npm run db:setup first.");
  process.exit(1);
}
if (!STRIPE_SECRET_KEY) {
  console.error(
    "STRIPE_SECRET_KEY is not set. Save your Stripe secret key in the project secrets, then run npm run billing:setup again."
  );
  process.exit(1);
}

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
const stripe = new Stripe(STRIPE_SECRET_KEY);

async function main() {
  const plans = await pool.query(
    `SELECT slug, name, price_cents AS "priceCents", stripe_price_id AS "stripePriceId"
     FROM plans WHERE price_cents > 0 ORDER BY sort_order`
  );

  if (plans.rows.length === 0) {
    console.error("No paid plans found. Run npm run db:setup first.");
    process.exitCode = 1;
    return;
  }

  for (const plan of plans.rows) {
    const lookupKey = `quotedeck_${plan.slug}_monthly_usd`;
    let priceId = plan.stripePriceId ?? null;

    // A stored ID can belong to another Stripe mode (test vs live) or be old.
    if (priceId) {
      try {
        const existing = await stripe.prices.retrieve(priceId);
        if (!existing.active) priceId = null;
      } catch {
        priceId = null;
      }
    }

    if (!priceId) {
      const found = await stripe.prices.list({
        lookup_keys: [lookupKey],
        active: true,
        limit: 1,
      });
      priceId = found.data[0]?.id ?? null;
    }

    if (!priceId) {
      const product = await stripe.products.create({
        name: `QuoteDeck ${plan.name}`,
        metadata: { plan: plan.slug },
      });
      const price = await stripe.prices.create({
        product: product.id,
        unit_amount: plan.priceCents,
        currency: "usd",
        recurring: { interval: "month" },
        lookup_key: lookupKey,
        metadata: { plan: plan.slug },
      });
      priceId = price.id;
    }

    await pool.query("UPDATE plans SET stripe_price_id = $2 WHERE slug = $1", [
      plan.slug,
      priceId,
    ]);
    console.log(
      `${plan.name}: $${(plan.priceCents / 100).toFixed(2)} per month -> ${priceId}`
    );
  }
}

main()
  .catch((err) => {
    console.error("Stripe setup failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
