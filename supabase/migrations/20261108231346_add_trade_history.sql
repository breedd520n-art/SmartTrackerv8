/*
# Trade history table for trading terminal

## Purpose
Stores paper-trading orders placed from the trading terminal so
users have a full executed-order history with timestamps.

## 1. New Table: trade_history
- id (uuid PK)
- user_id (uuid, defaults to auth.uid(), FK -> auth.users, CASCADE)
- asset_id (text, e.g. "btc", "eur_usd")
- asset_symbol (text, e.g. "BTC / USDT")
- side (text: buy | sell)
- order_type (text: market | limit)
- quantity (numeric, > 0)
- price (numeric, > 0)
- total_value (numeric, >= 0)
- status (text: filled | pending | canceled)
- created_at (timestamptz default now())

## 2. Security
RLS enabled, owner-scoped CRUD via auth.uid() checks.
user_id defaults to auth.uid() so client inserts that omit
user_id still satisfy WITH CHECK.
*/

CREATE TABLE IF NOT EXISTS trade_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_id text NOT NULL,
  asset_symbol text NOT NULL,
  side text NOT NULL CHECK (side IN ('buy', 'sell')),
  order_type text NOT NULL DEFAULT 'market' CHECK (order_type IN ('market', 'limit')),
  quantity numeric(20,8) NOT NULL CHECK (quantity > 0),
  price numeric(20,8) NOT NULL CHECK (price > 0),
  total_value numeric(20,8) NOT NULL DEFAULT 0 CHECK (total_value >= 0),
  status text NOT NULL DEFAULT 'filled' CHECK (status IN ('filled', 'pending', 'canceled')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE trade_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_trades" ON trade_history;
CREATE POLICY "select_own_trades" ON trade_history FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_trades" ON trade_history;
CREATE POLICY "insert_own_trades" ON trade_history FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_trades" ON trade_history;
CREATE POLICY "update_own_trades" ON trade_history FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_trades" ON trade_history;
CREATE POLICY "delete_own_trades" ON trade_history FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_trade_history_user ON trade_history(user_id);
CREATE INDEX IF NOT EXISTS idx_trade_history_created ON trade_history(created_at DESC);
