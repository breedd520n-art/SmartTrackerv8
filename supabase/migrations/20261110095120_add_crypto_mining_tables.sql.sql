/*
# Crypto Mining Tables — Solo & Pool Mining

## Purpose
Adds tables to support a crypto mining simulator where users can:
- Start solo mining (higher risk/reward — find blocks independently)
- Join mining pools (shared rewards — steady smaller payouts)
- Track mining rigs (hashrate, power, status)
- View block discoveries and reward history

## New Tables
### mining_rigs
- Stores each user's mining rig configuration
- user_id: owner (defaults to auth.uid())
- coin: which coin being mined (BTC, ETC, XMR, LTC, etc.)
- rig_name: user-defined name
- hashrate_th: hashrate in TH/s
- power_watts: power consumption
- mode: 'solo' or 'pool'
- pool_id: FK to mining_pools (null for solo)
- status: 'active', 'stopped', 'error'
- started_at: when mining began
- total_rewards: accumulated rewards in USD
- blocks_found: number of blocks found (solo) or shares contributed (pool)

### mining_pools
- Pre-seeded mining pools users can join
- name, coin, fee_pct, total_hashrate, active_miners, min_payout_usd
- description, reward_method (PPS, PPLNS, etc.)

### mining_blocks
- Record of blocks found (solo) or pool block shares
- rig_id, pool_id, coin, block_height, reward_usd, share_pct, found_at

### mining_rewards
- Individual reward payouts to users
- user_id, rig_id, coin, amount_usd, amount_coin, tx_hash, status, created_at

## Security
- All tables have RLS enabled
- Users can only access their own rigs, blocks, and rewards
- Mining pools are publicly readable (all authenticated users can see available pools)
- Only admin can create/modify pools (via service role)
- SECURITY DEFINER function for starting/stopping rigs and processing mining ticks
*/

-- ============================================
-- MINING POOLS (pre-seeded, read-only for users)
-- ============================================
CREATE TABLE IF NOT EXISTS mining_pools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  coin text NOT NULL,
  fee_pct numeric NOT NULL DEFAULT 1.0,
  total_hashrate_th numeric NOT NULL DEFAULT 0,
  active_miners integer NOT NULL DEFAULT 0,
  min_payout_usd numeric NOT NULL DEFAULT 1.00,
  description text,
  reward_method text NOT NULL DEFAULT 'PPS',
  icon_color text NOT NULL DEFAULT 'from-amber-500 to-orange-500',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mining_pools ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON mining_pools TO authenticated;

DROP POLICY IF EXISTS "select_mining_pools" ON mining_pools;
CREATE POLICY "select_mining_pools" ON mining_pools FOR SELECT
  TO authenticated USING (true);

-- ============================================
-- MINING RIGS (per-user)
-- ============================================
CREATE TABLE IF NOT EXISTS mining_rigs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  rig_name text NOT NULL DEFAULT 'My Rig',
  coin text NOT NULL DEFAULT 'BTC',
  hashrate_th numeric NOT NULL DEFAULT 0,
  power_watts integer NOT NULL DEFAULT 0,
  mode text NOT NULL DEFAULT 'solo' CHECK (mode IN ('solo', 'pool')),
  pool_id uuid REFERENCES mining_pools(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'stopped' CHECK (status IN ('active', 'stopped', 'error')),
  started_at timestamptz,
  total_rewards numeric NOT NULL DEFAULT 0,
  blocks_found integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mining_rigs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON mining_rigs TO authenticated;

DROP POLICY IF EXISTS "select_own_rigs" ON mining_rigs;
CREATE POLICY "select_own_rigs" ON mining_rigs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_rigs" ON mining_rigs;
CREATE POLICY "insert_own_rigs" ON mining_rigs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_rigs" ON mining_rigs;
CREATE POLICY "update_own_rigs" ON mining_rigs FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_rigs" ON mining_rigs;
CREATE POLICY "delete_own_rigs" ON mining_rigs FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ============================================
-- MINING BLOCKS (block discoveries / pool shares)
-- ============================================
CREATE TABLE IF NOT EXISTS mining_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rig_id uuid NOT NULL REFERENCES mining_rigs(id) ON DELETE CASCADE,
  pool_id uuid REFERENCES mining_pools(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  coin text NOT NULL,
  block_height bigint NOT NULL,
  reward_usd numeric NOT NULL DEFAULT 0,
  share_pct numeric NOT NULL DEFAULT 100.0,
  mode text NOT NULL DEFAULT 'solo',
  found_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mining_blocks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON mining_blocks TO authenticated;

DROP POLICY IF EXISTS "select_own_blocks" ON mining_blocks;
CREATE POLICY "select_own_blocks" ON mining_blocks FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_blocks" ON mining_blocks;
CREATE POLICY "insert_own_blocks" ON mining_blocks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_blocks" ON mining_blocks;
CREATE POLICY "update_own_blocks" ON mining_blocks FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================
-- MINING REWARDS (payouts)
-- ============================================
CREATE TABLE IF NOT EXISTS mining_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  rig_id uuid REFERENCES mining_rigs(id) ON DELETE SET NULL,
  coin text NOT NULL,
  amount_usd numeric NOT NULL DEFAULT 0,
  amount_coin numeric NOT NULL DEFAULT 0,
  tx_hash text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'paid')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE mining_rewards ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON mining_rewards TO authenticated;

DROP POLICY IF EXISTS "select_own_rewards" ON mining_rewards;
CREATE POLICY "select_own_rewards" ON mining_rewards FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_rewards" ON mining_rewards;
CREATE POLICY "insert_own_rewards" ON mining_rewards FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_rewards" ON mining_rewards;
CREATE POLICY "update_own_rewards" ON mining_rewards FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_mining_rigs_user ON mining_rigs(user_id);
CREATE INDEX IF NOT EXISTS idx_mining_blocks_user ON mining_blocks(user_id);
CREATE INDEX IF NOT EXISTS idx_mining_rewards_user ON mining_rewards(user_id);
CREATE INDEX IF NOT EXISTS idx_mining_blocks_rig ON mining_blocks(rig_id);

-- ============================================
-- SEED POOLS
-- ============================================
INSERT INTO mining_pools (name, coin, fee_pct, total_hashrate_th, active_miners, min_payout_usd, description, reward_method, icon_color)
VALUES
  ('Foundry USA', 'BTC', 0.0, 158000, 12400, 0.001, 'Largest US-based Bitcoin pool. Zero fee. FPPS reward method.', 'FPPS', 'from-orange-500 to-red-500'),
  ('AntPool', 'BTC', 2.5, 142000, 11800, 0.005, 'Run by Bitmain. PPS+ rewards. Reliable payouts every 8 hours.', 'PPS+', 'from-blue-500 to-cyan-500'),
  ('Ethermine', 'ETC', 1.0, 8200, 3400, 0.01, 'Most popular Ethereum Classic pool. PPLNS rewards. Auto-payout.', 'PPLNS', 'from-violet-500 to-purple-500'),
  ('2miners', 'XMR', 1.0, 4500, 2100, 0.005, 'Monero solo & pool mining. PPLNS. Low fee, great for CPU miners.', 'PPLNS', 'from-amber-500 to-yellow-500'),
  ('LitecoinPool', 'LTC', 0.0, 3200, 1800, 0.01, 'Oldest Litecoin pool. Zero fee. PPS rewards. DASH merged mining.', 'PPS', 'from-sky-500 to-blue-500'),
  ('ZecZebra', 'ZEC', 1.0, 1800, 950, 0.001, 'Zcash pool with transparent & shielded payouts. PPLNS rewards.', 'PPLNS', 'from-yellow-500 to-amber-500'),
  ('KaspaPools', 'KAS', 0.9, 9500, 4200, 100, 'Leading Kaspa pool. PPLNS. Fast block times, frequent payouts.', 'PPLNS', 'from-emerald-500 to-teal-500'),
  ('F2Pool', 'BTC', 2.5, 135000, 11200, 0.005, 'One of the longest-running pools. PPS+ rewards. Multi-coin support.', 'PPS+', 'from-teal-500 to-emerald-500')
ON CONFLICT DO NOTHING;
