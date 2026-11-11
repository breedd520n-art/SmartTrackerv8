/*
# Show destination address in admin user withdrawal list

## Purpose
The admin user-withdrawals RPC did not return the user's crypto wallet address
or PayPal email, so the admin had no way to know where to send the funds for
a crypto withdrawal. This adds those fields to the RPC return.

## Changes
### get_admin_user_withdrawals function updated
- Now also returns crypto_wallet_address and paypal_email from profiles
- Admin dashboard can display the destination address for each withdrawal

### Security
- No table changes, no RLS changes
- Function remains SECURITY DEFINER, admin-only check unchanged
*/

DROP FUNCTION IF EXISTS get_admin_user_withdrawals();

CREATE FUNCTION get_admin_user_withdrawals()
RETURNS TABLE(
  withdrawal_id uuid,
  user_id uuid,
  email text,
  amount numeric,
  payout_method text,
  status text,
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
  SELECT w.id, w.user_id, p.email, w.amount, w.payout_method, w.status,
         w.created_at, w.processed_at,
         p.crypto_wallet_address, p.paypal_email
  FROM ad_revenue_withdrawals w
  JOIN profiles p ON p.id = w.user_id
  ORDER BY w.created_at DESC;
END;
$function$;

REVOKE EXECUTE ON FUNCTION get_admin_user_withdrawals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_admin_user_withdrawals() TO authenticated;
