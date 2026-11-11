/*
# Add USDT BEP-20 as creator withdrawal method

## Changes
- app_creator_withdrawals: expand payout_method CHECK constraint to include 'usdt_bep20'
- This allows the creator to withdraw app revenue directly to their USDT BEP-20 wallet address
*/

ALTER TABLE app_creator_withdrawals DROP CONSTRAINT IF EXISTS app_creator_withdrawals_payout_method_check;
ALTER TABLE app_creator_withdrawals ADD CONSTRAINT app_creator_withdrawals_payout_method_check
  CHECK (payout_method IN ('paypal', 'crypto', 'usdt_bep20'));
