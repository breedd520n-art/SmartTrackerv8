ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS usdt_bep20_wallet_address text;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_usdt_bep20_wallet_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_usdt_bep20_wallet_check CHECK (usdt_bep20_wallet_address IS NULL OR usdt_bep20_wallet_address ~ '^0x[0-9A-Fa-f]{40}$');

CREATE TABLE IF NOT EXISTS public.usdt_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_usdt numeric(20,8) NOT NULL CHECK (amount_usdt > 0),
  network text NOT NULL DEFAULT 'BEP20' CHECK (network = 'BEP20'),
  wallet_address text NOT NULL CHECK (wallet_address ~ '^0x[0-9A-Fa-f]{40}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','paid')),
  tx_hash text,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS usdt_withdrawals_user_created_idx ON public.usdt_withdrawals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS usdt_withdrawals_status_idx ON public.usdt_withdrawals(status, created_at ASC);
ALTER TABLE public.usdt_withdrawals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS usdt_withdrawals_self_select ON public.usdt_withdrawals;
CREATE POLICY usdt_withdrawals_self_select ON public.usdt_withdrawals FOR SELECT TO authenticated USING (auth.uid() = user_id);
GRANT SELECT ON public.usdt_withdrawals TO authenticated;

CREATE OR REPLACE FUNCTION public.get_withdrawable_usdt_balance()
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_earned numeric; v_reserved numeric;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT COALESCE(SUM(amount), 0) INTO v_earned FROM public.rewards_ledger WHERE user_id = v_user AND currency = 'USDT' AND status = 'confirmed';
  SELECT COALESCE(SUM(amount_usdt), 0) INTO v_reserved FROM public.usdt_withdrawals WHERE user_id = v_user AND status IN ('pending','approved');
  RETURN GREATEST(v_earned - v_reserved, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.request_usdt_withdrawal(p_amount_usdt numeric, p_wallet_address text)
RETURNS public.usdt_withdrawals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_address text := lower(trim(p_wallet_address)); v_available numeric; v_result public.usdt_withdrawals;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_amount_usdt IS NULL OR p_amount_usdt <= 0 THEN RAISE EXCEPTION 'Withdrawal amount must be greater than zero'; END IF;
  IF v_address !~ '^0x[0-9a-f]{40}$' THEN RAISE EXCEPTION 'Enter a valid USDT BEP20 wallet address'; END IF;
  v_available := public.get_withdrawable_usdt_balance();
  IF p_amount_usdt > v_available THEN RAISE EXCEPTION 'Withdrawal amount exceeds available USDT earnings'; END IF;
  INSERT INTO public.profiles (id, usdt_bep20_wallet_address) VALUES (v_user, v_address) ON CONFLICT (id) DO UPDATE SET usdt_bep20_wallet_address = EXCLUDED.usdt_bep20_wallet_address, updated_at = now();
  INSERT INTO public.usdt_withdrawals (user_id, amount_usdt, wallet_address) VALUES (v_user, round(p_amount_usdt, 8), v_address) RETURNING * INTO v_result;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_withdrawable_usdt_balance() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_withdrawable_usdt_balance() TO authenticated;
REVOKE ALL ON FUNCTION public.request_usdt_withdrawal(numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_usdt_withdrawal(numeric, text) TO authenticated;
