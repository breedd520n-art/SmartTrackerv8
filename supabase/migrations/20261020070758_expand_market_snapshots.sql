/*
# Expand market_snapshots for more forex pairs

1. Modified Tables
   - `market_snapshots`: add columns for JPY/USD, AUD/USD, CAD/USD,
     CHF/USD, NZD/USD alongside existing EUR/USD and GBP/USD.
   - Existing eur_usd and gbp_usd columns are kept.

2. Notes
   - All new columns are nullable so the edge function can insert partial data.
*/

ALTER TABLE market_snapshots
  ADD COLUMN IF NOT EXISTS forex_jpy_usd numeric(12,6),
  ADD COLUMN IF NOT EXISTS forex_aud_usd numeric(12,6),
  ADD COLUMN IF NOT EXISTS forex_cad_usd numeric(12,6),
  ADD COLUMN IF NOT EXISTS forex_chf_usd numeric(12,6),
  ADD COLUMN IF NOT EXISTS forex_nzd_usd numeric(12,6);
