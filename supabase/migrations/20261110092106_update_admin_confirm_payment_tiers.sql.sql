/*
# Update admin_confirm_payment to support tier + billing cycle

## Purpose
The admin confirm payment RPC was not setting tier/billing_cycle on the
subscription when confirming a payment. This update infers tier and billing
cycle from the payment amount and billing_period_months, and sets renews_at.

## Changes
### admin_confirm_payment function updated
- Infers tier ('basic' or 'pro') from amount: >= $15 monthly or >= $100 annual = pro
- Infers billing_cycle from billing_period_months: 12 = annual, else monthly
- Sets tier, billing_cycle, renews_at on subscription insert/update
- renews_at = now + billing_period_months * 30 days

### Security
- No table changes, no RLS changes
- Function remains SECURITY DEFINER, admin-only check unchanged
*/

CREATE OR REPLACE FUNCTION admin_confirm_payment(p_payment_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  admin_check boolean;
  payment record;
  existing_sub record;
  referrer_id uuid;
  referred_code text;
  config_pct numeric;
  commission_amount numeric;
  currency_text text;
  v_tier text;
  v_cycle text;
  v_renews_at timestamptz;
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

  -- Infer tier + billing cycle from payment
  IF payment.billing_period_months >= 12 THEN
    v_cycle := 'annual';
    v_tier := CASE WHEN payment.amount_usd >= 100 THEN 'pro' ELSE 'basic' END;
  ELSE
    v_cycle := 'monthly';
    v_tier := CASE WHEN payment.amount_usd >= 15 THEN 'pro' ELSE 'basic' END;
  END IF;
  v_renews_at := now() + (COALESCE(payment.billing_period_months, 1) * interval '30 days');

  UPDATE subscription_payments SET status = 'confirmed', confirmed_at = now() WHERE id = p_payment_id;

  SELECT * INTO existing_sub FROM subscriptions WHERE user_id = payment.user_id;
  IF FOUND THEN
    UPDATE subscriptions SET
      status = 'active',
      tier = v_tier,
      billing_cycle = v_cycle,
      renews_at = v_renews_at,
      current_streak_months = GREATEST(1, current_streak_months + 1)
    WHERE user_id = payment.user_id;
  ELSE
    INSERT INTO subscriptions (user_id, status, tier, billing_cycle, renews_at, current_streak_months)
    VALUES (payment.user_id, 'active', v_tier, v_cycle, v_renews_at, 1);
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

  RETURN json_build_object('success', true, 'message', CONCAT('Payment confirmed — ', v_tier, ' ', v_cycle, ' subscription activated'));
END;
$function$;

REVOKE EXECUTE ON FUNCTION admin_confirm_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_confirm_payment(uuid) TO authenticated;
