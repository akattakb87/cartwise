-- CartWise schema. Safe to run repeatedly.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             text NOT NULL UNIQUE,
  verified_at       timestamptz,
  unsubscribed_at   timestamptz,
  unsubscribe_token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- One-time tokens for email verification and sign-in links. Only the hash is stored.
CREATE TABLE IF NOT EXISTS auth_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  purpose     text NOT NULL CHECK (purpose IN ('verify','login')),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text NOT NULL UNIQUE,
  brand         text NOT NULL,
  model         text NOT NULL,
  configuration text NOT NULL,          -- e.g. "with self-emptying dock"; what "exact model" means
  description   text NOT NULL DEFAULT '',
  category      text NOT NULL DEFAULT 'robot-vacuum',
  is_example    boolean NOT NULL DEFAULT false,   -- synthetic demo product
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS retailers (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE,
  name            text NOT NULL,
  data_basis      text NOT NULL DEFAULT 'manual',  -- how prices are obtained (manual check, approved API...)
  is_example      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS watches (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id             uuid NOT NULL REFERENCES products(id),
  target_cents           integer NOT NULL CHECK (target_cents > 0),
  condition              text NOT NULL DEFAULT 'new',
  status                 text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','paused')),
  last_alert_total_cents integer,
  last_alerted_at        timestamptz,
  activated_at           timestamptz,
  deleted_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS watches_one_per_product
  ON watches(user_id, product_id) WHERE deleted_at IS NULL;

-- A verified price observation. shipping_cents NULL means shipping is unknown.
CREATE TABLE IF NOT EXISTS observations (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id       uuid NOT NULL REFERENCES products(id),
  retailer_id      uuid NOT NULL REFERENCES retailers(id),
  price_cents      integer NOT NULL CHECK (price_cents > 0),
  shipping_cents   integer CHECK (shipping_cents >= 0),
  condition        text NOT NULL DEFAULT 'new',
  seller           text NOT NULL DEFAULT '',
  seller_approved  boolean NOT NULL DEFAULT true,
  in_stock         boolean NOT NULL DEFAULT true,
  exact_match      boolean NOT NULL DEFAULT true,   -- model + configuration confirmed against the listing
  requires_coupon  boolean NOT NULL DEFAULT false,
  offer_url        text NOT NULL,
  observed_at      timestamptz NOT NULL,
  source           text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','automated')),
  is_example       boolean NOT NULL DEFAULT false,
  note             text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS observations_latest
  ON observations(product_id, retailer_id, observed_at DESC);

-- Every decision the alert engine makes about a (watch, observation) pair.
CREATE TABLE IF NOT EXISTS evaluations (
  id              bigserial PRIMARY KEY,
  watch_id        uuid NOT NULL REFERENCES watches(id) ON DELETE CASCADE,
  observation_id  uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  decision        text NOT NULL,          -- 'eligible' or a suppression reason
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (watch_id, observation_id, decision)
);

CREATE TABLE IF NOT EXISTS alerts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  watch_id        uuid NOT NULL REFERENCES watches(id) ON DELETE CASCADE,
  observation_id  uuid NOT NULL REFERENCES observations(id),
  total_cents     integer NOT NULL,
  is_example      boolean NOT NULL DEFAULT false,
  email_status    text NOT NULL DEFAULT 'queued',
  clicked_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Every email sent (or logged in dev mode).
CREATE TABLE IF NOT EXISTS emails (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email     text NOT NULL,
  kind         text NOT NULL,
  subject      text NOT NULL,
  html         text NOT NULL,
  status       text NOT NULL,            -- 'sent' | 'dev_logged' | 'failed'
  provider_id  text,
  error        text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- User-test log for the submission: task -> hesitation -> change -> retest.
CREATE TABLE IF NOT EXISTS test_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant   text NOT NULL,
  task          text NOT NULL,
  hesitation    text NOT NULL DEFAULT '',
  change_made   text NOT NULL DEFAULT '',
  retest_result text NOT NULL DEFAULT '',
  completed_unaided boolean,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Target changes requested while signed out wait here until the email is confirmed.
ALTER TABLE watches ADD COLUMN IF NOT EXISTS pending_target_cents integer;
-- Target in force when the alert was sent (the watch's target can change later).
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS target_cents integer;

-- Black Friday deal-finder additions.
-- Strike-through "regular" price shown on the listing (the retailer's claim), optional.
ALTER TABLE observations ADD COLUMN IF NOT EXISTS regular_price_cents integer CHECK (regular_price_cents > 0);
CREATE INDEX IF NOT EXISTS products_category ON products(category) WHERE active;

-- Clicks from a deal card/list to the retailer (not from an alert email).
CREATE TABLE IF NOT EXISTS deal_clicks (
  id              bigserial PRIMARY KEY,
  observation_id  uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  source          text NOT NULL DEFAULT 'deal',
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Automated price sources (official retailer APIs only; no scraping).
ALTER TABLE products ADD COLUMN IF NOT EXISTS source text;        -- e.g. 'bestbuy'
ALTER TABLE products ADD COLUMN IF NOT EXISTS external_id text;   -- e.g. Best Buy SKU
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url text;
CREATE UNIQUE INDEX IF NOT EXISTS products_external ON products(source, external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS source_syncs (
  id            bigserial PRIMARY KEY,
  source        text NOT NULL,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  products      integer NOT NULL DEFAULT 0,
  observations  integer NOT NULL DEFAULT 0,
  error         text
);

-- Barcode used to match one product across every price source (14-digit GTIN).
ALTER TABLE products ADD COLUMN IF NOT EXISTS gtin text;
CREATE INDEX IF NOT EXISTS products_gtin ON products(gtin) WHERE gtin IS NOT NULL;

-- Affiliate network product feeds (Impact, CJ, Awin, Rakuten, Google-format). Matched to products by GTIN.
CREATE TABLE IF NOT EXISTS affiliate_feeds (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL,
  retailer_name   text NOT NULL,
  network         text NOT NULL DEFAULT 'other',
  url             text NOT NULL,
  mapping         jsonb NOT NULL DEFAULT '{}'::jsonb,   -- optional column overrides
  active          boolean NOT NULL DEFAULT true,
  last_run_at     timestamptz,
  last_status     text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
