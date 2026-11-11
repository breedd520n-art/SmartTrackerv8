/*
# Ad Revenue Sharing System

## Purpose
Tracks ad impressions and distributes ad revenue between users and the app.
Users earn a portion of ad revenue simply by using the app with ads displayed.
The revenue split is configurable (default: 50% user / 50% app).

## 1. New Table: ad_revenue_pool
Tracks the global ad revenue pool and each user's accumulated earnings.
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- total_impressions (integer, default 0) — number of ad views credited
- total_earnings (numeric, default 0) — cumulative earnings in USD
- available_balance (numeric, default 0) — withdrawable earnings
- withdrawn_amount (numeric, default 0) — total withdrawn to date
- last_impression_at (timestamptz) — most recent ad view
- created_at (timestamptz default now())
- updated_at (timestamptz default now())

## 2. New Table: ad_impressions
Individual ad view records for audit and analytics.
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- ad_unit (text) — which ad placement (e.g. 'terminal_banner', 'markets_card')
- revenue_cents (integer) — revenue generated in cents (user gets split)
- user_share_cents (integer) — user's portion in cents
- app_share_cents (integer) — app's portion in cents
- created_at (timestamptz default now())

## 3. New Table: ad_revenue_withdrawals
Withdrawal requests for earned ad revenue.
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- amount (numeric > 0)
- payout_method ('paypal' | 'crypto')
- status ('pending' | 'completed' | 'rejected')
- created_at (timestamptz default now())
- processed_at (timestamptz)

## 4. Security
RLS enabled on all tables. Owner-scoped CRUD via auth.uid().
user_id defaults to auth.uid() on all tables.
*/

CREATE TABLE IF NOT EXISTS ad_revenue_pool (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  total_impressions integer NOT NULL DEFAULT 0,
  total_earnings numeric(12,4) NOT NULL DEFAULT 0,
  available_balance numeric(12,4) NOT NULL DEFAULT 0,
  withdrawn_amount numeric(12,4) NOT NULL DEFAULT 0,
  last_impression_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE ad_revenue_pool ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON ad_revenue_pool TO authenticated;

DROP POLICY IF EXISTS "select_own_ad_pool" ON ad_revenue_pool;
CREATE POLICY "select_own_ad_pool" ON ad_revenue_pool FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_ad_pool" ON ad_revenue_pool;
CREATE POLICY "insert_own_ad_pool" ON ad_revenue_pool FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_ad_pool" ON ad_revenue_pool;
CREATE POLICY "update_own_ad_pool" ON ad_revenue_pool FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ad_revenue_pool_user ON ad_revenue_pool(user_id);

CREATE TABLE IF NOT EXISTS ad_impressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  ad_unit text NOT NULL DEFAULT 'terminal_banner',
  revenue_cents integer NOT NULL DEFAULT 0,
  user_share_cents integer NOT NULL DEFAULT 0,
  app_share_cents integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE ad_impressions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON ad_impressions TO authenticated;

DROP POLICY IF EXISTS "select_own_impressions" ON ad_impressions;
CREATE POLICY "select_own_impressions" ON ad_impressions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_impressions" ON ad_impressions;
CREATE POLICY "insert_own_impressions" ON ad_impressions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ad_impressions_user ON ad_impressions(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_impressions_created ON ad_impressions(created_at DESC);

CREATE TABLE IF NOT EXISTS ad_revenue_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(12,4) NOT NULL CHECK (amount > 0),
  payout_method text NOT NULL DEFAULT 'paypal' CHECK (payout_method IN ('paypal', 'crypto')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  created_at timestamptz DEFAULT now(),
  processed_at timestamptz
);

ALTER TABLE ad_revenue_withdrawals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON ad_revenue_withdrawals TO authenticated;

DROP POLICY IF EXISTS "select_own_withdrawals" ON ad_revenue_withdrawals;
CREATE POLICY "select_own_withdrawals" ON ad_revenue_withdrawals FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_withdrawals" ON ad_revenue_withdrawals;
CREATE POLICY "insert_own_withdrawals" ON ad_revenue_withdrawals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ad_withdrawals_user ON ad_revenue_withdrawals(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_withdrawals_created ON ad_revenue_withdrawals(created_at DESC);
