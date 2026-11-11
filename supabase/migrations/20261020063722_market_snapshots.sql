/*
# Market snapshots table

1. New Tables
   - `market_snapshots` — stores each polled market data point (crypto + forex)
     so the market-data edge function can compute a 24h forex change by
     comparing the latest rate to the previous snapshot.

2. Security
   - RLS enabled. Read access for authenticated users (shared market data).
   - No INSERT/UPDATE/DELETE policy for the frontend — only the service role
     (edge function) writes rows.
*/

CREATE TABLE IF NOT EXISTS market_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  bitcoin_usd numeric(18,2),
  ethereum_usd numeric(18,2),
  solana_usd numeric(18,2),
  eur_usd numeric(12,6),
  gbp_usd numeric(12,6)
);

ALTER TABLE market_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_market_snapshots" ON market_snapshots;
CREATE POLICY "select_market_snapshots" ON market_snapshots FOR SELECT
  TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_market_snapshots_created_at
  ON market_snapshots (created_at DESC);
