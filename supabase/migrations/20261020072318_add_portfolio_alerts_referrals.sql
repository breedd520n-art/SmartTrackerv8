/*
# Portfolio holdings, price alerts, and referral tracking

## Purpose
Adds three new tables to support features competitive with leading
market-tracking apps: a paper-trading portfolio, user-defined price
alerts, and referral conversion tracking.

## 1. New Tables

### portfolio_holdings
User-owned asset positions for paper portfolio tracking.
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- asset_id (text, e.g. "btc", "eur_usd") — matches the keys used by the market data engine
- asset_symbol (text, e.g. "BTC / USDT") — display label
- asset_category (text: crypto | forex)
- quantity (numeric, > 0)
- avg_buy_price (numeric, > 0)
- notes (text, nullable)
- created_at (timestamptz default now())
- UNIQUE(user_id, asset_id) — one position per asset per user

### price_alerts
User-defined price thresholds that trigger notifications.
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- asset_id (text)
- asset_symbol (text)
- target_price (numeric, > 0)
- direction (text: above | below)
- triggered (boolean default false)
- created_at (timestamptz default now())

### referral_tracking
Tracks referral conversions from the referral card on the home screen.
- id (uuid PK)
- referrer_user_id (uuid, FK -> auth.users, CASCADE)
- referral_code (text, unique)
- referred_email (text, nullable)
- status (text: pending | converted)
- reward_applied (boolean default false)
- created_at (timestamptz default now())

## 2. Security (RLS)
All three tables are owner-scoped:
- portfolio_holdings: owner can CRUD their own holdings
- price_alerts: owner can CRUD their own alerts
- referral_tracking: referrer can SELECT/INSERT/UPDATE their own rows

All policies use auth.uid() ownership checks, TO authenticated.
user_id columns default to auth.uid() so client inserts that omit
user_id still satisfy the WITH CHECK constraint.
*/

-- portfolio_holdings
CREATE TABLE IF NOT EXISTS portfolio_holdings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_id text NOT NULL,
  asset_symbol text NOT NULL,
  asset_category text NOT NULL DEFAULT 'crypto',
  quantity numeric(20,8) NOT NULL CHECK (quantity > 0),
  avg_buy_price numeric(20,8) NOT NULL CHECK (avg_buy_price > 0),
  notes text,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, asset_id)
);

ALTER TABLE portfolio_holdings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_holdings" ON portfolio_holdings;
CREATE POLICY "select_own_holdings" ON portfolio_holdings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_holdings" ON portfolio_holdings;
CREATE POLICY "insert_own_holdings" ON portfolio_holdings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_holdings" ON portfolio_holdings;
CREATE POLICY "update_own_holdings" ON portfolio_holdings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_holdings" ON portfolio_holdings;
CREATE POLICY "delete_own_holdings" ON portfolio_holdings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- price_alerts
CREATE TABLE IF NOT EXISTS price_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_id text NOT NULL,
  asset_symbol text NOT NULL,
  target_price numeric(20,8) NOT NULL CHECK (target_price > 0),
  direction text NOT NULL DEFAULT 'above' CHECK (direction IN ('above', 'below')),
  triggered boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE price_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_alerts" ON price_alerts;
CREATE POLICY "select_own_alerts" ON price_alerts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_alerts" ON price_alerts;
CREATE POLICY "insert_own_alerts" ON price_alerts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_alerts" ON price_alerts;
CREATE POLICY "update_own_alerts" ON price_alerts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_alerts" ON price_alerts;
CREATE POLICY "delete_own_alerts" ON price_alerts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- referral_tracking
CREATE TABLE IF NOT EXISTS referral_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text UNIQUE NOT NULL,
  referred_email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'converted')),
  reward_applied boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE referral_tracking ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_referrals" ON referral_tracking;
CREATE POLICY "select_own_referrals" ON referral_tracking FOR SELECT
  TO authenticated USING (auth.uid() = referrer_user_id);

DROP POLICY IF EXISTS "insert_own_referrals" ON referral_tracking;
CREATE POLICY "insert_own_referrals" ON referral_tracking FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = referrer_user_id);

DROP POLICY IF EXISTS "update_own_referrals" ON referral_tracking;
CREATE POLICY "update_own_referrals" ON referral_tracking FOR UPDATE
  TO authenticated USING (auth.uid() = referrer_user_id) WITH CHECK (auth.uid() = referrer_user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_portfolio_holdings_user ON portfolio_holdings(user_id);
CREATE INDEX IF NOT EXISTS idx_price_alerts_user ON price_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_referral_tracking_referrer ON referral_tracking(referrer_user_id);
