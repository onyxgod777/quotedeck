-- QuoteDeck schema. Run `npm run db:setup` to create these tables.

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plans (
  slug text PRIMARY KEY,
  name text NOT NULL,
  price_cents integer NOT NULL DEFAULT 0,
  client_limit integer,
  document_limit integer,
  stripe_price_id text,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workspaces (
  id text PRIMARY KEY,
  owner_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  settings jsonb NOT NULL,
  plan_id text NOT NULL DEFAULT 'starter',
  subscription_status text NOT NULL DEFAULT 'active',
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Columns added for billing on databases that already existed.
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS plan_id text NOT NULL DEFAULT 'starter';
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'active';
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS stripe_subscription_id text;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS current_period_end timestamptz;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS workspaces_stripe_customer_id_idx ON workspaces (stripe_customer_id);
CREATE INDEX IF NOT EXISTS workspaces_stripe_subscription_id_idx ON workspaces (stripe_subscription_id);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);

-- One-time links for password reset. The id is the SHA-256 hash of the token.
CREATE TABLE IF NOT EXISTS password_resets (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE INDEX IF NOT EXISTS password_resets_user_id_idx ON password_resets (user_id);

CREATE TABLE IF NOT EXISTS clients (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  company text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS clients_workspace_id_idx ON clients (workspace_id);

CREATE TABLE IF NOT EXISTS quotes (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  number text NOT NULL,
  client_id text NOT NULL REFERENCES clients(id),
  issue_date text NOT NULL,
  expiry_date text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'sent', 'accepted', 'declined')),
  items jsonb NOT NULL,
  tax_rate double precision NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  terms text NOT NULL DEFAULT '',
  invoice_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, number)
);

CREATE INDEX IF NOT EXISTS quotes_workspace_id_idx ON quotes (workspace_id);
CREATE INDEX IF NOT EXISTS quotes_client_id_idx ON quotes (client_id);

CREATE TABLE IF NOT EXISTS invoices (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  number text NOT NULL,
  client_id text NOT NULL REFERENCES clients(id),
  quote_id text,
  issue_date text NOT NULL,
  due_date text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'sent', 'paid')),
  items jsonb NOT NULL,
  tax_rate double precision NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  terms text NOT NULL DEFAULT '',
  paid_at text,
  last_reminder_at timestamptz,
  stripe_payment_intent_id text,
  pay_token text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, number)
);

-- Columns added for online invoice payments on databases that already existed.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pay_token text;
UPDATE invoices
   SET pay_token = md5(random()::text || id || clock_timestamp()::text)
 WHERE pay_token IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS invoices_pay_token_idx ON invoices (pay_token);

CREATE INDEX IF NOT EXISTS invoices_workspace_id_idx ON invoices (workspace_id);
CREATE INDEX IF NOT EXISTS invoices_client_id_idx ON invoices (client_id);
