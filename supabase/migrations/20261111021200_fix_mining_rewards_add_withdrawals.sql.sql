/*
# Fix mining rewards, add mining withdrawals, secure ad revenue withdrawals

## Problems Fixed
1. Mining rewards were astronomically high ($4.6 billion) because the block
   probability calculation was wrong. Now reset and fixed in frontend.
2. Ad revenue withdrawal updated balance from React state (race condition).
   Now uses a SECURITY DEFINER function that reads the live DB balance.
3. No mining withdrawal mechanism existed. Now added.

## New Tables
### mining_withdrawals
- Tracks withdrawal requests from mining rewards

## New Functions
### request_ad_revenue_withdrawal(p_amount, p_payout_method)
- Atomically checks balance, creates withdrawal, deducts from pool

### request_mining_withdrawal(p_amount, p_payout_method)
- Checks confirmed mining balance, creates withdrawal, marks rewards as paid

### admin_process_mining_withdrawal(p_withdrawal_id, p_approve)
- Admin approves or rejects; on reject, rewards revert to confirmed

### get_mining_balance()
- Returns user's confirmed (unpaid) mining reward total

### get_admin_mining_withdrawals()
- Returns all mining withdrawal requests for admin with user email + wallet
*/

-- ============================================
-- MINING WITHDRAWALS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS mining_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_usd numeric NOT NULL,
  payout_method text NOT NULL DEFAULT 'crypto',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  tx_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

ALTER TABLE mining_withdrawals ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON mining_withdrawals TO authenticated;

DROP POLICY IF EXISTS "select_own_mining_wd" ON mining_withdrawals;
CREATE POLICY "select_own_mining_wd" ON mining_withdrawals FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_mining_wd" ON mining_withdrawals;
CREATE POLICY "insert_own_mining_wd" ON mining_withdrawals FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_mining_wd" ON mining_withdrawals;
CREATE POLICY "update_own_mining_wd" ON mining_withdrawals FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_mining_wd" ON mining_withdrawals;
CREATE POLICY "delete_own_mining_wd" ON mining_withdrawals FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_mining_wd_user ON mining_withdrawals(user_id);

-- ============================================
-- CLEAN UP INVALID MINING DATA
-- ============================================
DELETE FROM mining_blocks;
DELETE FROM mining_rewards;
DELETE FROM mining_withdrawals;
UPDATE mining_rigs SET total_rewards = 0, blocks_found = 0, updated_at = now();

-- ============================================
-- AD REVENUE WITHDRAWAL FUNCTION (atomic)
-- ============================================
CREATE OR REPLACE FUNCTION request_ad_revenue_withdrawal(p_amount numeric, p_payout_method text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_pool record;
  v_withdrawal_id uuid;
BEGIN
  SELECT * INTO v_pool FROM ad_revenue_pool WHERE user_id = auth.uid() FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'No ad revenue pool found');
  END IF;

  IF p_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  IF p_amount > v_pool.available_balance THEN
    RETURN json_build_object('success', false, 'error', 'Amount exceeds available balance');
  END IF;

  INSERT INTO ad_revenue_withdrawals (user_id, amount, payout_method, status)
  VALUES (auth.uid(), p_amount, p_payout_method, 'pending')
  RETURNING id INTO v_withdrawal_id;

  UPDATE ad_revenue_pool
  SET available_balance = available_balance - p_amount,
      withdrawn_amount = withdrawn_amount + p_amount,
      updated_at = now()
  WHERE user_id = auth.uid();

  RETURN json_build_object('success', true, 'withdrawal_id', v_withdrawal_id, 'message', 'Withdrawal request submitted');
END;
$function$;

REVOKE EXECUTE ON FUNCTION request_ad_revenue_withdrawal(numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION request_ad_revenue_withdrawal(numeric, text) TO authenticated;

-- ============================================
-- GET MINING BALANCE FUNCTION
-- ============================================
CREATE OR REPLACE FUNCTION get_mining_balance()
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN COALESCE(
    (SELECT SUM(amount_usd) FROM mining_rewards WHERE user_id = auth.uid() AND status = 'confirmed'),
    0
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION get_mining_balance() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_mining_balance() TO authenticated;

-- ============================================
-- MINING WITHDRAWAL FUNCTION (atomic)
-- ============================================
CREATE OR REPLACE FUNCTION request_mining_withdrawal(p_amount numeric, p_payout_method text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_balance numeric;
  v_withdrawal_id uuid;
  v_remaining numeric;
  v_reward_id uuid;
  v_reward_amount numeric;
  v_rig_id uuid;
  v_coin text;
BEGIN
  SELECT get_mining_balance() INTO v_balance;

  IF p_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  IF p_amount > v_balance THEN
    RETURN json_build_object('success', false, 'error', 'Amount exceeds available mining balance');
  END IF;

  INSERT INTO mining_withdrawals (user_id, amount_usd, payout_method, status)
  VALUES (auth.uid(), p_amount, p_payout_method, 'pending')
  RETURNING id INTO v_withdrawal_id;

  -- Mark rewards as paid (oldest first) up to the withdrawal amount
  v_remaining := p_amount;

  FOR v_reward_id, v_reward_amount, v_rig_id, v_coin IN
    SELECT id, amount_usd, rig_id, coin FROM mining_rewards
    WHERE user_id = auth.uid() AND status = 'confirmed'
    ORDER BY created_at ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining <= 0;

    IF v_reward_amount <= v_remaining THEN
      UPDATE mining_rewards SET status = 'paid' WHERE id = v_reward_id;
      v_remaining := v_remaining - v_reward_amount;
    ELSE
      -- Partial: mark original as paid, insert remainder as new confirmed
      UPDATE mining_rewards SET status = 'paid' WHERE id = v_reward_id;
      INSERT INTO mining_rewards (user_id, rig_id, coin, amount_usd, amount_coin, status)
      VALUES (auth.uid(), v_rig_id, v_coin, v_reward_amount - v_remaining, 0, 'confirmed');
      v_remaining := 0;
    END IF;
  END LOOP;

  RETURN json_build_object('success', true, 'withdrawal_id', v_withdrawal_id, 'message', 'Mining withdrawal request submitted');
END;
$function$;

REVOKE EXECUTE ON FUNCTION request_mining_withdrawal(numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION request_mining_withdrawal(numeric, text) TO authenticated;

-- ============================================
-- ADMIN: GET MINING WITHDRAWALS
-- ============================================
CREATE OR REPLACE FUNCTION get_admin_mining_withdrawals()
RETURNS TABLE(
  withdrawal_id uuid,
  user_id uuid,
  email text,
  amount_usd numeric,
  payout_method text,
  status text,
  tx_hash text,
  created_at timestamptz,
  processed_at timestamptz,
  crypto_wallet_address text,
  paypal_email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  admin_check boolean;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  RETURN QUERY
  SELECT w.id, w.user_id, p.email, w.amount_usd, w.payout_method, w.status,
         w.tx_hash, w.created_at, w.processed_at,
         p.crypto_wallet_address, p.paypal_email
  FROM mining_withdrawals w
  JOIN profiles p ON p.id = w.user_id
  ORDER BY w.created_at DESC;
END;
$function$;

REVOKE EXECUTE ON FUNCTION get_admin_mining_withdrawals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_mining_withdrawals() TO authenticated;

-- ============================================
-- ADMIN: PROCESS MINING WITHDRAWAL
-- ============================================
CREATE OR REPLACE FUNCTION admin_process_mining_withdrawal(p_withdrawal_id uuid, p_approve boolean)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  admin_check boolean;
  v_withdrawal record;
BEGIN
  SELECT p.is_admin INTO admin_check FROM profiles p WHERE p.id = auth.uid();
  IF admin_check IS NULL OR admin_check = false THEN
    RAISE EXCEPTION 'Access denied: admin only';
  END IF;

  SELECT * INTO v_withdrawal FROM mining_withdrawals WHERE id = p_withdrawal_id AND status = 'pending';
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Withdrawal not found or already processed');
  END IF;

  IF p_approve THEN
    UPDATE mining_withdrawals SET status = 'completed', processed_at = now() WHERE id = p_withdrawal_id;
    RETURN json_build_object('success', true, 'message', 'Mining withdrawal approved');
  ELSE
    -- Reject: revert rewards from 'paid' back to 'confirmed'
    UPDATE mining_rewards SET status = 'confirmed'
    WHERE user_id = v_withdrawal.user_id
      AND status = 'paid'
      AND created_at <= v_withdrawal.created_at;

    UPDATE mining_withdrawals SET status = 'rejected', processed_at = now() WHERE id = p_withdrawal_id;
    RETURN json_build_object('success', true, 'message', 'Mining withdrawal rejected and funds returned');
  END IF;
END;
$function$;

REVOKE EXECUTE ON FUNCTION admin_process_mining_withdrawal(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_process_mining_withdrawal(uuid, boolean) TO authenticated;
