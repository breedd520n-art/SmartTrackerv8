/*
# Add Merchant Payment Config + Subscription Payments

## Purpose
Enable real subscription payments via USDT (BEP-20), USDC, and PayPal.
Track each payment attempt with a unique reference code so users can submit
payment and admins can confirm receipt, which activates the subscription,
creates an invoice, and triggers affiliate commissions.

## 1. New Table: merchant_payment_config
Stores the merchant's receiving addresses. Only service_role can read/write
(users see it via a SECURITY DEFINER function or edge function).

## 2. New Table: subscription_payments
Tracks individual payment attempts with status flow:
  pending -> submitted -> confirmed -> (canceled)
Each payment has a unique reference code the user includes with their transfer.

## 3. Security
- merchant_payment_config: RLS enabled, NO grants to anon/authenticated 
  (only service_role / edge function can read)
- subscription_payments: RLS enabled, user can see their own payments
  and insert new payment submissions, but only service_role can confirm
*/

-- Merchant payment config (singleton row — only service_role accesses)
CREATE TABLE IF NOT EXISTS merchant_payment_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usdt_bep20_address text,
  usdc_address text,
  paypal_email text,
  subscription_price_usd numeric(10,2) NOT NULL DEFAULT 9.99,
  affiliate_commission_pct numeric(5,2) NOT NULL DEFAULT 20.00,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE merchant_payment_config ENABLE ROW LEVEL SECURITY;
-- No grants to anon or authenticated — only service_role can access

-- Insert default row with merchant's addresses
INSERT INTO merchant_payment_config (usdt_bep20_address, usdc_address, paypal_email)
VALUES (
  '0xCc64a0b449d5Eb168ceE19920b08F6A4164413F4',
  '0xCc64a0b449d5Eb168ceE19920b08F6A4164413F4',
  'bottletorch@yahoo.com'
)
ON CONFLICT DO NOTHING;

-- Subscription payments table
CREATE TABLE IF NOT EXISTS subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reference_code text NOT NULL UNIQUE,
  payment_method text NOT NULL CHECK (payment_method IN ('usdt_bep20', 'usdc', 'paypal')),
  amount_usd numeric(10,2) NOT NULL DEFAULT 9.99,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'confirmed', 'canceled')),
  tx_hash text,
  paypal_transaction_id text,
  billing_period_months int NOT NULL DEFAULT 1,
  created_at timestamptz DEFAULT now(),
  submitted_at timestamptz,
  confirmed_at timestamptz
);

ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON subscription_payments TO authenticated;

CREATE POLICY "select_own_payments" ON subscription_payments FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "insert_own_payments" ON subscription_payments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

-- Users can update their own payments to "submitted" status (attach tx hash)
CREATE POLICY "update_own_payments" ON subscription_payments FOR UPDATE
  TO authenticated USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND status IN ('pending', 'submitted'));

CREATE INDEX IF NOT EXISTS idx_subscription_payments_user ON subscription_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_ref ON subscription_payments(reference_code);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON subscription_payments(status);
