/*
# Add Multi-Tier Pricing & Annual Billing Support

## Purpose
Introduces a two-tier subscription system (Basic $9.99/mo, Pro $19.99/mo) with
annual billing discounts (Basic $99/yr, Pro $199/yr) to maximize revenue per user
and reduce churn through annual commitments.

## Changes

### 1. merchant_payment_config — add pricing columns
- pro_monthly_price_usd (numeric, default 19.99) — Pro tier monthly price
- annual_basic_price_usd (numeric, default 99.00) — Basic annual price (~17% off)
- annual_pro_price_usd (numeric, default 199.00) — Pro annual price (~17% off)
- Existing subscription_price_usd becomes the "Basic monthly" price

### 2. subscriptions — add tier + billing cycle columns
- tier (text, default 'basic', CHECK in 'basic','pro') — which tier the user has
- billing_cycle (text, default 'monthly', CHECK in 'monthly','annual') — billing period
- renews_at (timestamptz, nullable) — when the current billing period ends/renews

### 3. Update get_admin_dashboard_stats to include tier breakdown
- Adds basic_subscribers, pro_subscribers, monthly_revenue, annual_revenue to stats
- Updates total_subscription_revenue to sum confirmed payments (already works)

### Security
- No new tables, no RLS changes needed
- Existing policies on subscriptions and merchant_payment_config remain unchanged
- The new columns are covered by existing grants on those tables
*/

-- 1. Add pricing columns to merchant_payment_config
ALTER TABLE merchant_payment_config
  ADD COLUMN IF NOT EXISTS pro_monthly_price_usd numeric DEFAULT 19.99;
ALTER TABLE merchant_payment_config
  ADD COLUMN IF NOT EXISTS annual_basic_price_usd numeric DEFAULT 99.00;
ALTER TABLE merchant_payment_config
  ADD COLUMN IF NOT EXISTS annual_pro_price_usd numeric DEFAULT 199.00;

-- Set values on existing row(s)
UPDATE merchant_payment_config
  SET pro_monthly_price_usd = 19.99,
      annual_basic_price_usd = 99.00,
      annual_pro_price_usd = 199.00
  WHERE pro_monthly_price_usd IS NULL OR annual_basic_price_usd IS NULL OR annual_pro_price_usd IS NULL;

-- 2. Add tier + billing cycle to subscriptions
ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'basic';

-- Add CHECK constraint (drop first for idempotency)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_tier_check') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_tier_check CHECK (tier IN ('basic', 'pro'));
  END IF;
END $$;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS billing_cycle text NOT NULL DEFAULT 'monthly';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_billing_cycle_check') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_billing_cycle_check CHECK (billing_cycle IN ('monthly', 'annual'));
  END IF;
END $$;

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS renews_at timestamptz;

-- 3. Update get_admin_dashboard_stats to include tier breakdown
CREATE OR REPLACE FUNCTION get_admin_dashboard_stats()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSON;
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  SELECT json_build_object(
    'total_users', (SELECT count(*) FROM profiles WHERE is_admin = false),
    'active_subscriptions', (SELECT count(*) FROM subscriptions WHERE status = 'active'),
    'trial_users', (SELECT count(*) FROM subscriptions WHERE status = 'trial'),
    'canceled_subscriptions', (SELECT count(*) FROM subscriptions WHERE status = 'canceled'),
    'basic_subscribers', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND tier = 'basic'),
    'pro_subscribers', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND tier = 'pro'),
    'monthly_subscribers', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND billing_cycle = 'monthly'),
    'annual_subscribers', (SELECT count(*) FROM subscriptions WHERE status = 'active' AND billing_cycle = 'annual'),
    'total_subscription_revenue', COALESCE((SELECT sum(amount_usd) FROM subscription_payments WHERE status = 'confirmed'), 0),
    'monthly_revenue', COALESCE((SELECT sum(amount_usd) FROM subscription_payments WHERE status = 'confirmed' AND billing_period_months = 1), 0),
    'annual_revenue', COALESCE((SELECT sum(amount_usd) FROM subscription_payments WHERE status = 'confirmed' AND billing_period_months = 12), 0),
    'pending_payments', (SELECT count(*) FROM subscription_payments WHERE status IN ('pending', 'submitted')),
    'submitted_payments', (SELECT count(*) FROM subscription_payments WHERE status = 'submitted'),
    'confirmed_payments', (SELECT count(*) FROM subscription_payments WHERE status = 'confirmed'),
    'total_ad_revenue_app_share', COALESCE((SELECT sum(app_share_cents) FROM ad_impressions) / 100.0, 0),
    'total_ad_impressions', (SELECT count(*) FROM ad_impressions),
    'pending_user_withdrawals', (SELECT count(*) FROM ad_revenue_withdrawals WHERE status = 'pending'),
    'total_user_withdrawals_amount', COALESCE((SELECT sum(amount) FROM ad_revenue_withdrawals WHERE status = 'completed'), 0),
    'pending_affiliate_commissions', COALESCE((SELECT sum(commission_amount) FROM affiliate_commissions WHERE status = 'pending'), 0),
    'total_affiliate_commissions_paid', COALESCE((SELECT sum(commission_amount) FROM affiliate_commissions WHERE status = 'paid'), 0),
    'total_partner_bonuses_paid', COALESCE((SELECT sum(total_bonus_paid_out) FROM user_partner_links), 0),
    'new_users_7d', (SELECT count(*) FROM profiles WHERE created_at >= now() - interval '7 days' AND is_admin = false),
    'new_users_30d', (SELECT count(*) FROM profiles WHERE created_at >= now() - interval '30 days' AND is_admin = false)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_admin_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_dashboard_stats() TO authenticated;
