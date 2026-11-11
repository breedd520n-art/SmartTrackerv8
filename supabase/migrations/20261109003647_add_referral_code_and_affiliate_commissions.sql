/*
# Add Referral Code to Profiles + Affiliate Commission Tracking

## Purpose
Fix the broken referral system by storing referral codes on the profile and
tracking affiliate commissions when referred users subscribe or link brokers.

## 1. Modified Table: profiles
- Added `referral_code` (text, unique) — each user's personal referral code
- Added `referred_by_code` (text, nullable) — the referral code that brought this user in

## 2. New Table: affiliate_commissions
Tracks commissions earned when a referred user takes a qualifying action
(subscribes, links a broker, places trades).
- id (uuid PK)
- referrer_user_id (uuid, FK -> auth.users, CASCADE) — who referred
- referred_user_id (uuid, FK -> auth.users, CASCADE) — who was referred
- commission_type (text: 'subscription' | 'broker_link' | 'trade_activity')
- commission_amount (numeric, default 0) — dollar amount earned
- status ('pending' | 'paid') — whether the commission has been paid out
- created_at (timestamptz default now())
- paid_at (timestamptz, nullable)

## 3. Security
- profiles: UPDATE granted (already had it) so users can set referral_code
- affiliate_commissions: RLS enabled, owner-scoped (referrer sees their commissions)
- referral_tracking: already exists with RLS, no changes needed
*/

-- Add referral columns to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referral_code text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referred_by_code text;

-- Create unique index on referral_code (partial — only for non-null values)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code ON profiles(referral_code) WHERE referral_code IS NOT NULL;

-- Affiliate commissions table
CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  commission_type text NOT NULL DEFAULT 'subscription' CHECK (commission_type IN ('subscription', 'broker_link', 'trade_activity')),
  commission_amount numeric(12,4) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at timestamptz DEFAULT now(),
  paid_at timestamptz
);

ALTER TABLE affiliate_commissions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON affiliate_commissions TO authenticated;

DROP POLICY IF EXISTS "select_own_commissions" ON affiliate_commissions;
CREATE POLICY "select_own_commissions" ON affiliate_commissions FOR SELECT
  TO authenticated USING (auth.uid() = referrer_user_id);

DROP POLICY IF EXISTS "insert_own_commissions" ON affiliate_commissions;
CREATE POLICY "insert_own_commissions" ON affiliate_commissions FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = referrer_user_id);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_referrer ON affiliate_commissions(referrer_user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_referred ON affiliate_commissions(referred_user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_created ON affiliate_commissions(created_at DESC);
