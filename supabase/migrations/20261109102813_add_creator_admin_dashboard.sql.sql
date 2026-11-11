/*
# Add Creator Admin Dashboard Support (fixed)

## Purpose
Enables the app creator to monitor all users, approve subscription payments,
view total app revenue, and withdraw accumulated app revenue.

## Changes
1. profiles: add is_admin boolean column (default false, creator set to true)
2. app_creator_withdrawals: new table for creator revenue withdrawals (admin-only RLS)
3-9. SECURITY DEFINER functions for admin analytics and operations (admin-only)
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
UPDATE profiles SET is_admin = true WHERE email = 'breedd520n@gmail.com';

CREATE TABLE IF NOT EXISTS app_creator_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amount numeric(12,2) NOT NULL,
  payout_method text NOT NULL CHECK (payout_method IN ('paypal', 'crypto')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  reference_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

ALTER TABLE app_creator_withdrawals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON app_creator_withdrawals TO authenticated;
GRANT SELECT, INSERT, UPDATE ON app_creator_withdrawals TO service_role;

DROP POLICY IF EXISTS "admin_select_creator_withdrawals" ON app_creator_withdrawals;
CREATE POLICY "admin_select_creator_withdrawals"
ON app_creator_withdrawals FOR SELECT
TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

DROP POLICY IF EXISTS "admin_insert_creator_withdrawals" ON app_creator_withdrawals;
CREATE POLICY "admin_insert_creator_withdrawals"
ON app_creator_withdrawals FOR INSERT
TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

DROP POLICY IF EXISTS "admin_update_creator_withdrawals" ON app_creator_withdrawals;
CREATE POLICY "admin_update_creator_withdrawals"
ON app_creator_withdrawals FOR UPDATE
TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true))
WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND is_admin = true));

-- 3. get_admin_dashboard_stats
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
    'total_subscription_revenue', COALESCE((SELECT sum(amount_usd) FROM subscription_payments WHERE status = 'confirmed'), 0),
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

-- 4. get_admin_users_list
CREATE OR REPLACE FUNCTION get_admin_users_list()
RETURNS TABLE(
  user_id uuid,
  email text,
  created_at timestamptz,
  sub_status text,
  trial_end_date timestamptz,
  streak_months integer,
  payment_count bigint,
  total_paid numeric,
  referral_code text,
  referred_by_code text,
  admin_flag boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.email,
    p.created_at,
    s.status,
    s.trial_end_date,
    COALESCE(s.current_streak_months, 0),
    COALESCE(pay.cnt, 0),
    COALESCE(pay.total, 0),
    p.referral_code,
    p.referred_by_code,
    p.is_admin
  FROM profiles p
  LEFT JOIN subscriptions s ON s.user_id = p.id
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt, COALESCE(sum(amount_usd), 0) AS total
    FROM subscription_payments sp
    WHERE sp.user_id = p.id AND sp.status = 'confirmed'
  ) pay ON true
  ORDER BY p.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_admin_users_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_users_list() TO authenticated;

-- 5. get_admin_payments
CREATE OR REPLACE FUNCTION get_admin_payments()
RETURNS TABLE(
  payment_id uuid,
  user_id uuid,
  email text,
  reference_code text,
  payment_method text,
  amount_usd numeric,
  status text,
  tx_hash text,
  paypal_transaction_id text,
  created_at timestamptz,
  submitted_at timestamptz,
  confirmed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  RETURN QUERY
  SELECT
    sp.id,
    sp.user_id,
    p.email,
    sp.reference_code,
    sp.payment_method,
    sp.amount_usd,
    sp.status,
    sp.tx_hash,
    sp.paypal_transaction_id,
    sp.created_at,
    sp.submitted_at,
    sp.confirmed_at
  FROM subscription_payments sp
  JOIN profiles p ON p.id = sp.user_id
  ORDER BY sp.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_admin_payments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_payments() TO authenticated;

-- 6. admin_confirm_payment
CREATE OR REPLACE FUNCTION admin_confirm_payment(p_payment_id uuid)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
  payment record;
  existing_sub record;
  referrer_id uuid;
  referred_code text;
  config_pct numeric;
  commission_amount numeric;
  currency_text text;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  SELECT * INTO payment FROM subscription_payments WHERE id = p_payment_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Payment not found');
  END IF;
  IF payment.status = 'confirmed' THEN
    RETURN json_build_object('success', false, 'error', 'Payment already confirmed');
  END IF;

  UPDATE subscription_payments SET status = 'confirmed', confirmed_at = now() WHERE id = p_payment_id;

  SELECT * INTO existing_sub FROM subscriptions WHERE user_id = payment.user_id;
  IF FOUND THEN
    UPDATE subscriptions SET status = 'active', current_streak_months = GREATEST(1, current_streak_months + 1)
    WHERE user_id = payment.user_id;
  ELSE
    INSERT INTO subscriptions (user_id, status, current_streak_months) VALUES (payment.user_id, 'active', 1);
  END IF;

  currency_text := CASE payment.payment_method WHEN 'usdt_bep20' THEN 'USDT' WHEN 'usdc' THEN 'USDC' ELSE 'USD' END;
  INSERT INTO invoices (user_id, amount_paid, payment_currency, payment_date, cashback_processed)
  VALUES (payment.user_id, payment.amount_usd, currency_text, now(), false);

  SELECT referred_by_code INTO referred_code FROM profiles WHERE id = payment.user_id;
  IF referred_code IS NOT NULL THEN
    SELECT id INTO referrer_id FROM profiles WHERE referral_code = referred_code LIMIT 1;
    IF referrer_id IS NOT NULL THEN
      SELECT COALESCE(affiliate_commission_pct, 20) INTO config_pct FROM merchant_payment_config LIMIT 1;
      commission_amount := (payment.amount_usd * config_pct) / 100;
      INSERT INTO affiliate_commissions (referrer_user_id, referred_user_id, commission_type, commission_amount, status)
      VALUES (referrer_id, payment.user_id, 'subscription', commission_amount, 'pending');
      UPDATE referral_tracking SET status = 'converted'
      WHERE referrer_user_id = referrer_id AND referral_code = referred_code;
    END IF;
  END IF;

  RETURN json_build_object('success', true, 'message', 'Payment confirmed and subscription activated');
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_confirm_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_confirm_payment(uuid) TO authenticated;

-- 7. admin_cancel_payment
CREATE OR REPLACE FUNCTION admin_cancel_payment(p_payment_id uuid)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  UPDATE subscription_payments SET status = 'canceled'
  WHERE id = p_payment_id AND status IN ('pending', 'submitted');

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Payment not found or already processed');
  END IF;

  RETURN json_build_object('success', true, 'message', 'Payment canceled');
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_cancel_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_cancel_payment(uuid) TO authenticated;

-- 8. admin_process_user_withdrawal
CREATE OR REPLACE FUNCTION admin_process_user_withdrawal(p_withdrawal_id uuid, p_approve boolean)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
  withdrawal record;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  SELECT * INTO withdrawal FROM ad_revenue_withdrawals WHERE id = p_withdrawal_id AND status = 'pending';
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Withdrawal not found or already processed');
  END IF;

  IF p_approve THEN
    UPDATE ad_revenue_withdrawals SET status = 'completed', processed_at = now() WHERE id = p_withdrawal_id;
    RETURN json_build_object('success', true, 'message', 'Withdrawal approved');
  ELSE
    UPDATE ad_revenue_withdrawals SET status = 'rejected', processed_at = now() WHERE id = p_withdrawal_id;
    UPDATE ad_revenue_pool
    SET available_balance = available_balance + withdrawal.amount,
        withdrawn_amount = withdrawn_amount - withdrawal.amount,
        updated_at = now()
    WHERE user_id = withdrawal.user_id;
    RETURN json_build_object('success', true, 'message', 'Withdrawal rejected and funds returned to user');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_process_user_withdrawal(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_process_user_withdrawal(uuid, boolean) TO authenticated;

-- 9. get_admin_user_withdrawals
CREATE OR REPLACE FUNCTION get_admin_user_withdrawals()
RETURNS TABLE(
  withdrawal_id uuid,
  user_id uuid,
  email text,
  amount numeric,
  payout_method text,
  status text,
  created_at timestamptz,
  processed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  RETURN QUERY
  SELECT w.id, w.user_id, p.email, w.amount, w.payout_method, w.status, w.created_at, w.processed_at
  FROM ad_revenue_withdrawals w
  JOIN profiles p ON p.id = w.user_id
  ORDER BY w.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_admin_user_withdrawals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_user_withdrawals() TO authenticated;
