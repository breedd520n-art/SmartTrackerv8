/*
# Smart Tracker — Core Schema (v2.0)

1. Overview
   Smart Tracker is a multi-user trading-signals dashboard with a premium
   subscription, a 6-month cash-back streak engine, and a partner broker
   bonus matrix. This migration creates the five core collections from the
   blueprint (Users profile, Subscriptions, Invoices, Partner_Integrations,
   User_Partner_Links) as Postgres tables with row-level security, plus
   seeds two default partner integrations.

2. New Tables
   - `profiles`  — extends auth.users with payout routing info (paypal email,
     crypto wallet, preferred method). One row per authenticated user.
   - `subscriptions` — per-user subscription state machine
     (trial | active | canceled | paused), trial_end_date, streak counter.
   - `invoices` — monthly billing records that cash-back is calculated against.
   - `partner_integrations` — admin-editable catalog of broker/app partners
     with referral link templates and bonus payout rates. Seeded with
     Axi Select and FundingPips.
   - `user_partner_links` — a user's linked partner accounts with verification
     status and lifetime bonus paid out.

3. Security (RLS)
   - All tables have RLS enabled.
   - `profiles`, `subscriptions`, `invoices`, `user_partner_links` are
     owner-scoped: each authenticated user may only SELECT/INSERT/UPDATE/
     DELETE their own rows (auth.uid() = user_id). Owner columns default to
     auth.uid() so client inserts that omit user_id still satisfy WITH CHECK.
   - `partner_integrations` is a shared catalog: readable by authenticated
     users (SELECT only). No INSERT/UPDATE/DELETE policy is granted to the
     frontend — only the service role (admin dashboard) can modify it.

4. Notes
   - `profiles.id` references auth.users(id) and equals the owner; the INSERT
     policy checks auth.uid() = id.
   - subscriptions/invoices/user_partner_links use user_id DEFAULT auth.uid().
   - On sign-up the frontend inserts a profiles row and a subscriptions row
     with status='trial' and trial_end_date = now() + interval '72 hours'.
*/

-- PROFILES (extends auth.users with payout routing)
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  paypal_email text,
  crypto_wallet_address text,
  preferred_payout_method text NOT NULL DEFAULT 'paypal'
    CHECK (preferred_payout_method IN ('paypal','crypto')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile" ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile" ON profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- SUBSCRIPTIONS
CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'trial'
    CHECK (status IN ('trial','active','canceled','paused')),
  start_date timestamptz NOT NULL DEFAULT now(),
  trial_end_date timestamptz,
  current_streak_months integer NOT NULL DEFAULT 1
);
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_subscriptions" ON subscriptions;
CREATE POLICY "select_own_subscriptions" ON subscriptions FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_subscriptions" ON subscriptions;
CREATE POLICY "insert_own_subscriptions" ON subscriptions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_subscriptions" ON subscriptions;
CREATE POLICY "update_own_subscriptions" ON subscriptions FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_subscriptions" ON subscriptions;
CREATE POLICY "delete_own_subscriptions" ON subscriptions FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- INVOICES
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  amount_paid numeric(10,2) NOT NULL DEFAULT 9.99,
  payment_currency text NOT NULL DEFAULT 'USD'
    CHECK (payment_currency IN ('USD','USDC','USDT')),
  payment_date timestamptz NOT NULL DEFAULT now(),
  cashback_processed boolean NOT NULL DEFAULT false
);
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_invoices" ON invoices;
CREATE POLICY "select_own_invoices" ON invoices FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_invoices" ON invoices;
CREATE POLICY "insert_own_invoices" ON invoices FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_invoices" ON invoices;
CREATE POLICY "update_own_invoices" ON invoices FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_invoices" ON invoices;
CREATE POLICY "delete_own_invoices" ON invoices FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- PARTNER INTEGRATIONS (admin-editable shared catalog)
CREATE TABLE IF NOT EXISTS partner_integrations (
  partner_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_name text NOT NULL,
  integration_type text NOT NULL DEFAULT 'broker'
    CHECK (integration_type IN ('broker','app')),
  referral_link_template text NOT NULL,
  bonus_payout_rate numeric(5,4) NOT NULL DEFAULT 0.05,
  bonus_display_text text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE partner_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_partner_integrations" ON partner_integrations;
CREATE POLICY "select_partner_integrations" ON partner_integrations FOR SELECT
  TO authenticated USING (true);

-- USER PARTNER LINKS
CREATE TABLE IF NOT EXISTS user_partner_links (
  link_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES partner_integrations(partner_id) ON DELETE CASCADE,
  external_account_number text NOT NULL,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','approved','disconnected')),
  total_bonus_paid_out numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, partner_id)
);
ALTER TABLE user_partner_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_links" ON user_partner_links;
CREATE POLICY "select_own_links" ON user_partner_links FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_links" ON user_partner_links;
CREATE POLICY "insert_own_links" ON user_partner_links FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_links" ON user_partner_links;
CREATE POLICY "update_own_links" ON user_partner_links FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_links" ON user_partner_links;
CREATE POLICY "delete_own_links" ON user_partner_links FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- SEED default partners (idempotent: only insert if table empty)
INSERT INTO partner_integrations
  (partner_name, integration_type, referral_link_template, bonus_payout_rate, bonus_display_text)
SELECT 'Axi Select', 'broker', 'https://www.axi.com/?ref=SMARTTRACKER', 0.05,
       '5% Cash-Back Matrix Trigger Enabled'
WHERE NOT EXISTS (SELECT 1 FROM partner_integrations);

INSERT INTO partner_integrations
  (partner_name, integration_type, referral_link_template, bonus_payout_rate, bonus_display_text)
SELECT 'FundingPips', 'broker', 'https://fundingpips.com/?ref=SMARTTRACKER', 0.03,
       '3% Bonus Allocation Boost'
WHERE NOT EXISTS (
  SELECT 1 FROM partner_integrations WHERE partner_name = 'FundingPips'
);
