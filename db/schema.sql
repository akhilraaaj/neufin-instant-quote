-- Neufin Instant Quote: database schema
-- Six tables. Uniqueness rules live in the database, so double counting
-- is impossible even if the app code has a bug or two requests race.

DROP TABLE IF EXISTS transactions, quotes, consumption_records, energy_credentials, consents, sites CASCADE;

-- A business site Neufin has looked up (copied from the utility registry after OTP)
CREATE TABLE sites (
  id                   SERIAL PRIMARY KEY,
  consumer_no          TEXT NOT NULL,
  discom               TEXT NOT NULL,
  company_name         TEXT NOT NULL,
  tariff_category      TEXT NOT NULL,
  contract_demand_kva  INTEGER NOT NULL,
  email                TEXT NOT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (consumer_no, discom)
);

-- The customer's permission to share data: what, why, until when
CREATE TABLE consents (
  id           SERIAL PRIMARY KEY,
  site_id      INTEGER NOT NULL REFERENCES sites(id),
  scope        TEXT[] NOT NULL,            -- e.g. {energy_passport, meter_digest}
  purpose      TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('active', 'denied', 'revoked')),
  granted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ
);

-- Credentials the customer's (mock) wallet presented to Neufin
CREATE TABLE energy_credentials (
  id            SERIAL PRIMARY KEY,
  site_id       INTEGER NOT NULL REFERENCES sites(id),
  consent_id    INTEGER NOT NULL REFERENCES consents(id),
  type          TEXT NOT NULL CHECK (type IN ('energy_passport', 'meter_digest')),
  payload       JSONB NOT NULL,
  signature     TEXT NOT NULL,             -- Ed25519, base64
  verified_at   TIMESTAMPTZ,
  verify_error  TEXT,
  presented_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (consent_id, type)
);

-- Monthly usage, stored only after the Meter Digest passes verification
CREATE TABLE consumption_records (
  id                 SERIAL PRIMARY KEY,
  site_id            INTEGER NOT NULL REFERENCES sites(id),
  billing_month      TEXT NOT NULL,        -- 'YYYY-MM'
  kvah               NUMERIC(14, 2) NOT NULL,
  billed_demand_kva  NUMERIC(10, 2),       -- mock billing extension
  bill_amount_inr    NUMERIC(14, 2),       -- mock billing extension (display only)
  UNIQUE (site_id, billing_month)
);

-- An indicative savings comparison, with every input saved so it can be shown again unchanged
CREATE TABLE quotes (
  id                    SERIAL PRIMARY KEY,
  site_id               INTEGER NOT NULL REFERENCES sites(id),
  consent_id            INTEGER NOT NULL REFERENCES consents(id),
  plan_id               TEXT NOT NULL,
  annual_kvah           NUMERIC(14, 2) NOT NULL,
  current_cost_paise    BIGINT NOT NULL,
  neufin_cost_paise     BIGINT NOT NULL,
  savings_paise         BIGINT NOT NULL,
  monthly               JSONB NOT NULL,
  assumptions           JSONB NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- THE ENERGY TRANSACTION: one customer-confirmed request to proceed with a plan,
-- for one site and one supply period. Procurement intent, not a signed contract.
CREATE TABLE transactions (
  id                    SERIAL PRIMARY KEY,
  reference             TEXT NOT NULL UNIQUE,
  quote_id              INTEGER NOT NULL UNIQUE REFERENCES quotes(id),  -- one request per quote
  site_id               INTEGER NOT NULL REFERENCES sites(id),
  plan_id               TEXT NOT NULL,
  supply_start          DATE NOT NULL,
  supply_end            DATE NOT NULL,
  expected_annual_kvah  NUMERIC(14, 2) NOT NULL,
  status                TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'cancelled')),
  idempotency_key       TEXT NOT NULL UNIQUE,                          -- safe retries
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only one live request per site and supply start date
CREATE UNIQUE INDEX one_active_request_per_site_period
  ON transactions (site_id, supply_start)
  WHERE status = 'requested';
