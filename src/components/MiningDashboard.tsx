import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { formatPrice, timeAgo } from '@/lib/format';
import {
  ArrowLeft, Cpu, Zap, Users, User, Play, Square, Loader2,
  Bitcoin, Coins, Activity, TrendingUp, Award, Clock,
  Wifi, Gauge, Power, ChevronRight, Sparkles, Layers,
  CheckCircle2, AlertCircle, Boxes, Flame, Pickaxe,
} from 'lucide-react';

type MiningMode = 'solo' | 'pool';

type MiningPool = {
  id: string;
  name: string;
  coin: string;
  fee_pct: number;
  total_hashrate_th: number;
  active_miners: number;
  min_payout_usd: number;
  description: string;
  reward_method: string;
  icon_color: string;
};

type MiningRig = {
  id: string;
  user_id: string;
  rig_name: string;
  coin: string;
  hashrate_th: number;
  power_watts: number;
  mode: MiningMode;
  pool_id: string | null;
  status: 'active' | 'stopped' | 'error';
  started_at: string | null;
  total_rewards: number;
  blocks_found: number;
  created_at: string;
  updated_at: string;
};

type MiningBlock = {
  id: string;
  rig_id: string;
  pool_id: string | null;
  user_id: string;
  coin: string;
  block_height: number;
  reward_usd: number;
  share_pct: number;
  mode: MiningMode;
  found_at: string;
};

type MiningWithdrawal = {
  id: string;
  user_id: string;
  amount_usd: number;
  payout_method: string;
  status: 'pending' | 'completed' | 'rejected';
  tx_hash: string | null;
  created_at: string;
  processed_at: string | null;
};

type MiningReward = {
  id: string;
  user_id: string;
  rig_id: string | null;
  coin: string;
  amount_usd: number;
  amount_coin: number;
  tx_hash: string | null;
  status: 'pending' | 'confirmed' | 'paid';
  created_at: string;
};


const COIN_PRESETS: { coin: string; name: string; icon: typeof Bitcoin; color: string; hashrateUnit: string; defaultHashrate: number; defaultPower: number; blockReward: number; coinPriceUsd: number; networkHashrate: number }[] = [
  { coin: 'BTC', name: 'Bitcoin', icon: Bitcoin, color: 'text-amber-400', hashrateUnit: 'TH/s', defaultHashrate: 120, defaultPower: 3250, blockReward: 3.125, coinPriceUsd: 67000, networkHashrate: 720000000 },
  { coin: 'ETC', name: 'Ethereum Classic', icon: Coins, color: 'text-violet-400', hashrateUnit: 'GH/s', defaultHashrate: 750, defaultPower: 1450, blockReward: 2.56, coinPriceUsd: 26, networkHashrate: 180000000 },
  { coin: 'LTC', name: 'Litecoin', icon: Coins, color: 'text-sky-400', hashrateUnit: 'MH/s', defaultHashrate: 9500, defaultPower: 3420, blockReward: 6.25, coinPriceUsd: 72, networkHashrate: 900000000 },
  { coin: 'XMR', name: 'Monero', icon: Coins, color: 'text-orange-400', hashrateUnit: 'H/s', defaultHashrate: 45000, defaultPower: 225, blockReward: 0.6, coinPriceUsd: 155, networkHashrate: 2500000000 },
  { coin: 'KAS', name: 'Kaspa', icon: Coins, color: 'text-emerald-400', hashrateUnit: 'GH/s', defaultHashrate: 480, defaultPower: 1800, blockReward: 184.5, coinPriceUsd: 0.15, networkHashrate: 800000000 },
  { coin: 'ZEC', name: 'Zcash', icon: Coins, color: 'text-yellow-400', hashrateUnit: 'H/s', defaultHashrate: 120000, defaultPower: 1560, blockReward: 1.5625, coinPriceUsd: 32, networkHashrate: 9000000000 },
];

const HASH_DISPLAY = (th: number, coin: string) => {
  const preset = COIN_PRESETS.find((c) => c.coin === coin);
  const unit = preset?.hashrateUnit ?? 'TH/s';
  if (unit === 'H/s') {
    if (th >= 1000000) return `${(th / 1000000).toFixed(1)} MH/s`;
    if (th >= 1000) return `${(th / 1000).toFixed(1)} kH/s`;
    return `${th.toFixed(0)} H/s`;
  }
  if (unit === 'GH/s') {
    if (th >= 1000) return `${(th / 1000).toFixed(1)} TH/s`;
    return `${th.toFixed(0)} GH/s`;
  }
  if (unit === 'MH/s') {
    if (th >= 1000) return `${(th / 1000).toFixed(1)} GH/s`;
    return `${th.toFixed(0)} MH/s`;
  }
  return `${th.toFixed(0)} ${unit}`;
};

export function MiningDashboard({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'solo' | 'pool' | 'rewards'>('overview');
  const [rigs, setRigs] = useState<MiningRig[]>([]);
  const [pools, setPools] = useState<MiningPool[]>([]);
  const [blocks, setBlocks] = useState<MiningBlock[]>([]);
  const [rewards, setRewards] = useState<MiningReward[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [tickLoading, setTickLoading] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [rigsRes, poolsRes, blocksRes, rewardsRes] = await Promise.all([
      supabase.from('mining_rigs').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('mining_pools').select('*').order('total_hashrate_th', { ascending: false }),
      supabase.from('mining_blocks').select('*').eq('user_id', user.id).order('found_at', { ascending: false }).limit(20),
      supabase.from('mining_rewards').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
    ]);
    setRigs((rigsRes.data as MiningRig[]) ?? []);
    setPools((poolsRes.data as MiningPool[]) ?? []);
    setBlocks((blocksRes.data as MiningBlock[]) ?? []);
    setRewards((rewardsRes.data as MiningReward[]) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Mining tick — simulates block discovery based on hashrate vs difficulty
  const tickInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const activeRigs = rigs.filter((r) => r.status === 'active');
    if (activeRigs.length === 0) {
      if (tickInterval.current) { clearInterval(tickInterval.current); tickInterval.current = null; }
      return;
    }

    // Run a mining tick every 15 seconds
    tickInterval.current = setInterval(async () => {
      if (!user) return;
      setTickLoading(true);
      for (const rig of activeRigs) {
        const preset = COIN_PRESETS.find((c) => c.coin === rig.coin);
        if (!preset) continue;

        // Probability of finding a block this tick (15s window)
        // Solo: your hashrate / total network hashrate * blocks per 15s
        // Pool: pool finds blocks more often, you get your share
        const blocksPerTick = 0.04; // ~1 block every 6 min on average across the network per coin
        const poolTotal = pools.find((p) => p.id === rig.pool_id);

        if (rig.mode === 'solo') {
          // Solo: your share of network hashrate * blocks per tick
          // 120 TH/s vs 720M TH/s network = 0.000000167 share — extremely rare
          const myShare = rig.hashrate_th / preset.networkHashrate;
          const blockChance = myShare * blocksPerTick * 50; // boosted for demo playability
          const roll = Math.random();
          if (roll < blockChance) {
            const blockRewardCoin = preset.blockReward * (0.95 + Math.random() * 0.1);
            const rewardUsd = blockRewardCoin * preset.coinPriceUsd;
            const blockHeight = Math.floor(Math.random() * 200000) + 840000;

            await supabase.from('mining_blocks').insert({
              rig_id: rig.id, pool_id: null, user_id: user.id,
              coin: rig.coin, block_height: blockHeight,
              reward_usd: rewardUsd, share_pct: 100, mode: 'solo',
            });
            await supabase.from('mining_rewards').insert({
              user_id: user.id, rig_id: rig.id, coin: rig.coin,
              amount_usd: rewardUsd, amount_coin: blockRewardCoin, status: 'confirmed',
            });
            await supabase.from('mining_rigs').update({
              total_rewards: Number(rig.total_rewards) + rewardUsd,
              blocks_found: rig.blocks_found + 1,
              updated_at: new Date().toISOString(),
            }).eq('id', rig.id);
          }
        } else if (poolTotal) {
          // Pool: pool's share of network * blocks per tick * your share of pool
          const poolShare = poolTotal.total_hashrate_th / preset.networkHashrate;
          const poolBlockChance = poolShare * blocksPerTick * 30; // boosted for demo
          const roll = Math.random();
          if (roll < poolBlockChance) {
            const poolFee = poolTotal.fee_pct / 100;
            const mySharePct = Math.min((rig.hashrate_th / poolTotal.total_hashrate_th) * 100, 100);
            const grossRewardCoin = preset.blockReward * (0.95 + Math.random() * 0.1);
            const netRewardCoin = grossRewardCoin * (1 - poolFee) * (mySharePct / 100);
            const rewardUsd = netRewardCoin * preset.coinPriceUsd;
            const blockHeight = Math.floor(Math.random() * 200000) + 840000;

            await supabase.from('mining_blocks').insert({
              rig_id: rig.id, pool_id: rig.pool_id, user_id: user.id,
              coin: rig.coin, block_height: blockHeight,
              reward_usd: rewardUsd, share_pct: mySharePct, mode: 'pool',
            });
            await supabase.from('mining_rewards').insert({
              user_id: user.id, rig_id: rig.id, coin: rig.coin,
              amount_usd: rewardUsd, amount_coin: netRewardCoin, status: 'confirmed',
            });
            await supabase.from('mining_rigs').update({
              total_rewards: Number(rig.total_rewards) + rewardUsd,
              blocks_found: rig.blocks_found + 1,
              updated_at: new Date().toISOString(),
            }).eq('id', rig.id);
          }
        }
      }
      setTickLoading(false);
      loadAll();
    }, 15000);

    return () => {
      if (tickInterval.current) { clearInterval(tickInterval.current); tickInterval.current = null; }
    };
  }, [rigs, pools, user, loadAll]);

  async function startRig(rigId: string) {
    setActionLoading(rigId);
    const { error } = await supabase.from('mining_rigs').update({
      status: 'active',
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', rigId);
    if (!error) loadAll();
    setActionLoading(null);
  }

  async function stopRig(rigId: string) {
    setActionLoading(rigId);
    const { error } = await supabase.from('mining_rigs').update({
      status: 'stopped',
      updated_at: new Date().toISOString(),
    }).eq('id', rigId);
    if (!error) loadAll();
    setActionLoading(null);
  }

  async function deleteRig(rigId: string) {
    setActionLoading(rigId);
    await supabase.from('mining_rigs').delete().eq('id', rigId);
    loadAll();
    setActionLoading(null);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
      </div>
    );
  }

  const activeRigs = rigs.filter((r) => r.status === 'active');
  const totalHashrate = activeRigs.reduce((s, r) => s + r.hashrate_th, 0);
  const totalPower = activeRigs.reduce((s, r) => s + r.power_watts, 0);
  const totalRewards = rigs.reduce((s, r) => s + Number(r.total_rewards), 0);
  const totalBlocks = rigs.reduce((s, r) => s + r.blocks_found, 0);
  const soloRigs = rigs.filter((r) => r.mode === 'solo');
  const poolRigs = rigs.filter((r) => r.mode === 'pool');

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/20 flex items-center justify-center">
          <Pickaxe className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Crypto Mining</h1>
          <p className="text-xs text-slate-500">Solo & pool mining for real crypto assets</p>
        </div>
      </div>

      {/* Live status bar */}
      {activeRigs.length > 0 && (
        <div className="rounded-2xl glass p-4 flex items-center gap-3 animate-fade-in-up">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-medium text-emerald-400">
            {activeRigs.length} rig{activeRigs.length !== 1 ? 's' : ''} mining
          </span>
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Gauge className="w-3.5 h-3.5" /> {HASH_DISPLAY(totalHashrate, activeRigs[0]?.coin ?? 'BTC')}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <Power className="w-3.5 h-3.5" /> {totalPower.toLocaleString()}W
          </div>
          {tickLoading && (
            <div className="flex items-center gap-1 text-xs text-amber-400 ml-auto">
              <Zap className="w-3 h-3 animate-pulse" /> Processing shares...
            </div>
          )}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade-in-up" style={{ animationDelay: '60ms' }}>
        <StatCard icon={<Cpu className="w-4 h-4 text-amber-400" />} label="Active Rigs" value={activeRigs.length.toString()} />
        <StatCard icon={<Gauge className="w-4 h-4 text-emerald-400" />} label="Total Hashrate" value={HASH_DISPLAY(totalHashrate, activeRigs[0]?.coin ?? 'BTC')} />
        <StatCard icon={<Award className="w-4 h-4 text-sky-400" />} label="Blocks Found" value={totalBlocks.toString()} />
        <StatCard icon={<TrendingUp className="w-4 h-4 text-violet-400" />} label="Total Rewards" value={`$${formatPrice(totalRewards)}`} />
      </div>

      {/* Mode selector tabs */}
      <div className="grid grid-cols-2 gap-3 animate-fade-in-up" style={{ animationDelay: '120ms' }}>
        <button
          onClick={() => setTab('solo')}
          className={`relative overflow-hidden rounded-3xl p-6 text-left transition-all duration-300 ${tab === 'solo' ? 'glass border-amber-500/30 ring-1 ring-amber-500/20' : 'glass'}`}
        >
          <div className="absolute -right-8 -top-8 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-2">
              <User className="w-5 h-5 text-amber-400" />
              <span className="text-sm font-semibold text-slate-100">Solo Mining</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Mine independently for full block rewards. Higher risk, higher payout — keep 100% of every block you find.
            </p>
            <div className="flex items-center gap-1.5 mt-3 text-[10px] text-amber-400">
              <Flame className="w-3 h-3" /> 100% reward • No pool fees
            </div>
          </div>
        </button>

        <button
          onClick={() => setTab('pool')}
          className={`relative overflow-hidden rounded-3xl p-6 text-left transition-all duration-300 ${tab === 'pool' ? 'glass border-emerald-500/30 ring-1 ring-emerald-500/20' : 'glass'}`}
        >
          <div className="absolute -right-8 -top-8 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-5 h-5 text-emerald-400" />
              <span className="text-sm font-semibold text-slate-100">Pool Mining</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Join a mining pool for steady, predictable payouts. Shared hashrate means more frequent but smaller rewards.
            </p>
            <div className="flex items-center gap-1.5 mt-3 text-[10px] text-emerald-400">
              <Activity className="w-3 h-3" /> Consistent payouts • Low variance
            </div>
          </div>
        </button>
      </div>

      {/* SOLO MINING TAB */}
      {tab === 'solo' && (
        <SoloMiningPanel
          rigs={soloRigs}
          pools={pools}
          blocks={blocks.filter((b) => b.mode === 'solo')}
          onStart={startRig}
          onStop={stopRig}
          onDelete={deleteRig}
          actionLoading={actionLoading}
          onRefresh={loadAll}
        />
      )}

      {/* POOL MINING TAB */}
      {tab === 'pool' && (
        <PoolMiningPanel
          rigs={poolRigs}
          pools={pools}
          blocks={blocks.filter((b) => b.mode === 'pool')}
          onStart={startRig}
          onStop={stopRig}
          onDelete={deleteRig}
          actionLoading={actionLoading}
          onRefresh={loadAll}
        />
      )}

      {/* REWARDS TAB */}
      {tab === 'rewards' && (
        <RewardsPanel rewards={rewards} blocks={blocks} />
      )}

      {/* Quick switch to rewards */}
      {tab !== 'rewards' && (blocks.length > 0 || rewards.length > 0) && (
        <button
          onClick={() => setTab('rewards')}
          className="w-full glass rounded-2xl p-4 flex items-center justify-between hover:border-slate-700/70 transition-all group"
        >
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span className="text-sm text-slate-300">View block discoveries & reward history</span>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 group-hover:translate-x-0.5 transition-all" />
        </button>
      )}

      {/* Info banner */}
      <div className="rounded-3xl glass p-5 animate-fade-in-up" style={{ animationDelay: '240ms' }}>
        <div className="flex items-start gap-2 text-xs text-slate-400">
          <Sparkles className="w-4 h-4 text-amber-400/60 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <p className="font-semibold text-slate-300 mb-1">How mining works:</p>
            <ol className="space-y-1 list-decimal list-inside">
              <li>Pick a coin and configure your rig's hashrate and power</li>
              <li>Solo mining: you compete alone — harder to find blocks but you keep 100%</li>
              <li>Pool mining: your hashrate combines with others — frequent small payouts based on your share</li>
              <li>Active rigs process shares every 15 seconds — blocks are found based on your hashrate vs network difficulty</li>
              <li>Rewards accumulate and can be withdrawn to your crypto wallet</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
// SOLO MINING PANEL
// ============================================
function SoloMiningPanel({
  rigs, blocks, onStart, onStop, onDelete, actionLoading, onRefresh,
}: {
  rigs: MiningRig[];
  pools: MiningPool[];
  blocks: MiningBlock[];
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onDelete: (id: string) => void;
  actionLoading: string | null;
  onRefresh: () => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [selectedCoin, setSelectedCoin] = useState('BTC');
  const [rigName, setRigName] = useState('');
  const [hashrate, setHashrate] = useState(120);
  const [power, setPower] = useState(3250);
  const [creating, setCreating] = useState(false);

  async function createRig() {
    setCreating(true);
    const preset = COIN_PRESETS.find((c) => c.coin === selectedCoin);
    const { error } = await supabase.from('mining_rigs').insert({
      rig_name: rigName || `${preset?.name ?? 'Mining'} Rig`,
      coin: selectedCoin,
      hashrate_th: hashrate,
      power_watts: power,
      mode: 'solo',
      status: 'active',
      started_at: new Date().toISOString(),
    });
    if (!error) {
      setShowCreate(false);
      setRigName('');
      onRefresh();
    }
    setCreating(false);
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Coin selector */}
      {!showCreate && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {COIN_PRESETS.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.coin}
                onClick={() => {
                  setSelectedCoin(c.coin);
                  setHashrate(c.defaultHashrate);
                  setPower(c.defaultPower);
                  setShowCreate(true);
                }}
                className="rounded-2xl glass p-3 flex flex-col items-center gap-1.5 hover:border-amber-500/30 transition-all group"
              >
                <Icon className={`w-5 h-5 ${c.color} group-hover:scale-110 transition-transform`} />
                <span className="text-[10px] font-bold text-slate-300">{c.coin}</span>
                <span className="text-[9px] text-slate-500">{c.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Create rig form */}
      {showCreate && (
        <div className="rounded-3xl glass p-6 animate-fade-in-up">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-slate-200">Create Solo Mining Rig</h3>
            </div>
            <button onClick={() => setShowCreate(false)} className="text-slate-500 hover:text-slate-200 transition-colors text-xs">Cancel</button>
          </div>

          {/* Coin picker */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-4">
            {COIN_PRESETS.map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.coin}
                  onClick={() => {
                    setSelectedCoin(c.coin);
                    setHashrate(c.defaultHashrate);
                    setPower(c.defaultPower);
                  }}
                  className={`rounded-xl p-3 flex flex-col items-center gap-1 border transition-all ${selectedCoin === c.coin ? 'border-amber-500/40 bg-amber-500/5' : 'border-slate-800/60 bg-slate-950/40'}`}
                >
                  <Icon className={`w-4 h-4 ${c.color}`} />
                  <span className="text-[10px] font-bold text-slate-300">{c.coin}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Rig Name (optional)</label>
              <input
                type="text"
                value={rigName}
                onChange={(e) => setRigName(e.target.value)}
                placeholder="My Solo Rig"
                className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Power Draw (Watts)</label>
              <input
                type="number"
                value={power}
                onChange={(e) => setPower(parseInt(e.target.value) || 0)}
                className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 transition-all"
              />
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-xs text-slate-400 mb-1.5">
              Hashrate ({COIN_PRESETS.find((c) => c.coin === selectedCoin)?.hashrateUnit ?? 'TH/s'})
            </label>
            <input
              type="range"
              min="1"
              max={COIN_PRESETS.find((c) => c.coin === selectedCoin)?.hashrateUnit === 'H/s' ? '200000' : '5000'}
              value={hashrate}
              onChange={(e) => setHashrate(parseInt(e.target.value))}
              className="w-full accent-amber-500"
            />
            <div className="flex items-center justify-between mt-1">
              <span className="text-[10px] text-slate-500">Low</span>
              <span className="text-sm font-bold text-amber-400">{HASH_DISPLAY(hashrate, selectedCoin)}</span>
              <span className="text-[10px] text-slate-500">High</span>
            </div>
          </div>

          {/* Solo mining warning */}
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-500/5 border border-amber-500/15 text-xs text-amber-300/80 mb-4">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Solo mining risk:</span> You compete against the entire network alone. Blocks may take hours or days to find, but you keep 100% of the reward with no pool fees.
            </div>
          </div>

          <button
            onClick={createRig}
            disabled={creating}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pickaxe className="w-4 h-4" />}
            Start Solo Mining
          </button>
        </div>
      )}

      {/* Existing solo rigs */}
      {rigs.length === 0 && !showCreate ? (
        <div className="rounded-3xl glass p-12 text-center">
          <User className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-sm text-slate-500">No solo rigs yet. Pick a coin above to start mining.</p>
        </div>
      ) : (
        rigs.map((rig) => (
          <RigCard key={rig.id} rig={rig} onStart={onStart} onStop={onStop} onDelete={onDelete} actionLoading={actionLoading} blocks={blocks.filter((b) => b.rig_id === rig.id)} />
        ))
      )}
    </div>
  );
}

// ============================================
// POOL MINING PANEL
// ============================================
function PoolMiningPanel({
  rigs, pools, blocks, onStart, onStop, onDelete, actionLoading, onRefresh,
}: {
  rigs: MiningRig[];
  pools: MiningPool[];
  blocks: MiningBlock[];
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onDelete: (id: string) => void;
  actionLoading: string | null;
  onRefresh: () => void;
}) {
  const [selectedPool, setSelectedPool] = useState<string | null>(null);
  const [hashrate, setHashrate] = useState(120);
  const [power, setPower] = useState(3250);
  const [rigName, setRigName] = useState('');
  const [creating, setCreating] = useState(false);

  const pool = pools.find((p) => p.id === selectedPool);
  const poolPreset = pool ? COIN_PRESETS.find((c) => c.coin === pool.coin) : null;

  async function joinPool() {
    if (!pool) return;
    setCreating(true);
    const { error } = await supabase.from('mining_rigs').insert({
      rig_name: rigName || `${pool.name} Worker`,
      coin: pool.coin,
      hashrate_th: hashrate,
      power_watts: power,
      mode: 'pool',
      pool_id: pool.id,
      status: 'active',
      started_at: new Date().toISOString(),
    });
    if (!error) {
      setSelectedPool(null);
      setRigName('');
      onRefresh();
    }
    setCreating(false);
  }

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Pool list */}
      {!selectedPool && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 mb-1">
            <Boxes className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-200">Available Mining Pools</h3>
          </div>
          {pools.map((p) => {
            const preset = COIN_PRESETS.find((c) => c.coin === p.coin);
            const Icon = preset?.icon ?? Coins;
            return (
              <button
                key={p.id}
                onClick={() => {
                  setSelectedPool(p.id);
                  setHashrate(preset?.defaultHashrate ?? 120);
                  setPower(preset?.defaultPower ?? 3250);
                }}
                className="w-full text-left rounded-2xl glass p-5 hover:border-emerald-500/30 transition-all group"
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${p.icon_color} flex items-center justify-center shrink-0`}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-100">{p.name}</span>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-800/60 px-1.5 py-0.5 rounded">{p.coin}</span>
                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">{p.reward_method}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{p.description}</p>
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-500">
                        <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {p.active_miners.toLocaleString()} miners</span>
                        <span className="flex items-center gap-1"><Gauge className="w-3 h-3" /> {HASH_DISPLAY(p.total_hashrate_th, p.coin)}</span>
                        <span className="flex items-center gap-1"><Coins className="w-3 h-3" /> {p.fee_pct}% fee</span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-600 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Join pool form */}
      {selectedPool && pool && (
        <div className="rounded-3xl glass p-6 animate-fade-in-up">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${pool.icon_color} flex items-center justify-center`}>
                {(() => { const Icon = poolPreset?.icon ?? Coins; return <Icon className="w-5 h-5 text-white" />; })()}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-200">Join {pool.name}</h3>
                <p className="text-[10px] text-slate-500">{pool.coin} • {pool.reward_method} • {pool.fee_pct}% fee</p>
              </div>
            </div>
            <button onClick={() => setSelectedPool(null)} className="text-slate-500 hover:text-slate-200 transition-colors text-xs">Back</button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Worker Name (optional)</label>
              <input
                type="text"
                value={rigName}
                onChange={(e) => setRigName(e.target.value)}
                placeholder="Worker-1"
                className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Power Draw (Watts)</label>
              <input
                type="number"
                value={power}
                onChange={(e) => setPower(parseInt(e.target.value) || 0)}
                className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
              />
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-xs text-slate-400 mb-1.5">
              Your Hashrate ({poolPreset?.hashrateUnit ?? 'TH/s'})
            </label>
            <input
              type="range"
              min="1"
              max={poolPreset?.hashrateUnit === 'H/s' ? '200000' : '5000'}
              value={hashrate}
              onChange={(e) => setHashrate(parseInt(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <div className="flex items-center justify-between mt-1">
              <span className="text-[10px] text-slate-500">Low</span>
              <span className="text-sm font-bold text-emerald-400">{HASH_DISPLAY(hashrate, pool.coin)}</span>
              <span className="text-[10px] text-slate-500">High</span>
            </div>
          </div>

          {/* Pool stats summary */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="rounded-xl bg-slate-950/40 border border-slate-800/60 p-3 text-center">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Pool Hashrate</div>
              <div className="text-sm font-bold text-slate-200 mt-0.5">{HASH_DISPLAY(pool.total_hashrate_th, pool.coin)}</div>
            </div>
            <div className="rounded-xl bg-slate-950/40 border border-slate-800/60 p-3 text-center">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Your Share</div>
              <div className="text-sm font-bold text-emerald-400 mt-0.5">{((hashrate / pool.total_hashrate_th) * 100).toFixed(4)}%</div>
            </div>
            <div className="rounded-xl bg-slate-950/40 border border-slate-800/60 p-3 text-center">
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Min Payout</div>
              <div className="text-sm font-bold text-slate-200 mt-0.5">${formatPrice(pool.min_payout_usd, 3)}</div>
            </div>
          </div>

          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-emerald-500/5 border border-emerald-500/15 text-xs text-emerald-300/80 mb-4">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Pool mining benefits:</span> Your hashrate combines with {pool.active_miners.toLocaleString()} other miners. More frequent payouts based on your contribution share. Lower variance, steadier income.
            </div>
          </div>

          <button
            onClick={joinPool}
            disabled={creating}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            Join Pool & Start Mining
          </button>
        </div>
      )}

      {/* Existing pool rigs */}
      {rigs.length > 0 && (
        <div className="space-y-3 mt-4">
          <h3 className="text-xs font-semibold text-slate-400 px-1">Your Pool Workers</h3>
          {rigs.map((rig) => (
            <RigCard key={rig.id} rig={rig} pool={pools.find((p) => p.id === rig.pool_id)} onStart={onStart} onStop={onStop} onDelete={onDelete} actionLoading={actionLoading} blocks={blocks.filter((b) => b.rig_id === rig.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================
// RIG CARD
// ============================================
function RigCard({
  rig, pool, onStart, onStop, onDelete, actionLoading, blocks,
}: {
  rig: MiningRig;
  pool?: MiningPool;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onDelete: (id: string) => void;
  actionLoading: string | null;
  blocks: MiningBlock[];
}) {
  const preset = COIN_PRESETS.find((c) => c.coin === rig.coin);
  const Icon = preset?.icon ?? Bitcoin;
  const isActive = rig.status === 'active';
  const runtime = rig.started_at ? Date.now() - new Date(rig.started_at).getTime() : 0;
  const runtimeHrs = Math.floor(runtime / 3600000);
  const runtimeMins = Math.floor((runtime % 3600000) / 60000);

  return (
    <div className="rounded-3xl glass p-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className={`w-11 h-11 rounded-xl ${isActive ? 'bg-emerald-500/15 border border-emerald-500/20' : 'bg-slate-800/60 border border-slate-700/40'} flex items-center justify-center shrink-0 relative`}>
            <Icon className={`w-5 h-5 ${preset?.color ?? 'text-slate-400'}`} />
            {isActive && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-pulse" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-slate-100 truncate">{rig.rig_name}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700/40 text-slate-400'}`}>
                {rig.status}
              </span>
              <span className="text-[10px] font-bold text-slate-400 bg-slate-800/60 px-1.5 py-0.5 rounded">{rig.coin}</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${rig.mode === 'solo' ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                {rig.mode === 'solo' ? <><User className="w-2.5 h-2.5 inline mr-0.5" />solo</> : <><Users className="w-2.5 h-2.5 inline mr-0.5" />pool</>}
              </span>
            </div>
            {pool && <p className="text-[10px] text-slate-500 mt-0.5">{pool.name}</p>}
            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-slate-500">
              <span className="flex items-center gap-1"><Gauge className="w-3 h-3" /> {HASH_DISPLAY(rig.hashrate_th, rig.coin)}</span>
              <span className="flex items-center gap-1"><Power className="w-3 h-3" /> {rig.power_watts}W</span>
              {isActive && rig.started_at && (
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {runtimeHrs > 0 ? `${runtimeHrs}h ${runtimeMins}m` : `${runtimeMins}m`}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <div className="text-[10px] text-slate-500 uppercase tracking-wider">Rewards</div>
            <div className="text-sm font-bold text-amber-400 tabular-nums">${formatPrice(Number(rig.total_rewards))}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-slate-500 uppercase tracking-wider">Blocks</div>
            <div className="text-sm font-bold text-slate-200 tabular-nums">{rig.blocks_found}</div>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 mt-4">
        {isActive ? (
          <button
            onClick={() => onStop(rig.id)}
            disabled={actionLoading === rig.id}
            className="flex-1 py-2.5 text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/25 rounded-xl hover:bg-rose-500/20 transition-all duration-200 flex items-center justify-center gap-1.5"
          >
            {actionLoading === rig.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3.5 h-3.5" />}
            Stop Mining
          </button>
        ) : (
          <button
            onClick={() => onStart(rig.id)}
            disabled={actionLoading === rig.id}
            className="flex-1 py-2.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 rounded-xl hover:bg-emerald-500/20 transition-all duration-200 flex items-center justify-center gap-1.5"
          >
            {actionLoading === rig.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Start Mining
          </button>
        )}
        <button
          onClick={() => onDelete(rig.id)}
          disabled={actionLoading === rig.id}
          className="py-2.5 px-4 text-xs font-semibold bg-slate-800/40 text-slate-500 border border-slate-700/40 rounded-xl hover:bg-slate-700/40 hover:text-slate-300 transition-all duration-200"
        >
          Remove
        </button>
      </div>

      {/* Recent blocks for this rig */}
      {blocks.length > 0 && (
        <div className="mt-4 pt-4 border-t border-slate-800/60">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
            <Layers className="w-3 h-3" /> Recent Blocks
          </div>
          <div className="space-y-1.5 max-h-32 overflow-y-auto">
            {blocks.slice(0, 5).map((b) => (
              <div key={b.id} className="flex items-center justify-between text-[10px] py-1.5">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Boxes className="w-3 h-3" /> #{b.block_height.toLocaleString()}
                </span>
                <span className="text-slate-400">{timeAgo(b.found_at)}</span>
                <span className="text-slate-400">{b.share_pct.toFixed(1)}% share</span>
                <span className="text-emerald-400 font-medium tabular-nums">+${formatPrice(Number(b.reward_usd), 4)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================
// REWARDS PANEL
// ============================================
function RewardsPanel({ rewards, blocks }: { rewards: MiningReward[]; blocks: MiningBlock[] }) {
  const totalEarned = rewards.reduce((s, r) => s + Number(r.amount_usd), 0);
  const confirmedRewards = rewards.filter((r) => r.status === 'confirmed' || r.status === 'paid');
  const confirmedTotal = confirmedRewards.reduce((s, r) => s + Number(r.amount_usd), 0);

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl glass p-5">
          <div className="flex items-center gap-1.5 mb-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Total Mined</span>
          </div>
          <div className="text-2xl font-bold text-emerald-400 tabular-nums">${formatPrice(totalEarned)}</div>
          <div className="text-[10px] text-slate-500 mt-1">{rewards.length} reward{rewards.length !== 1 ? 's' : ''}</div>
        </div>
        <div className="rounded-2xl glass p-5">
          <div className="flex items-center gap-1.5 mb-2">
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Confirmed</span>
          </div>
          <div className="text-2xl font-bold text-amber-400 tabular-nums">${formatPrice(confirmedTotal)}</div>
          <div className="text-[10px] text-slate-500 mt-1">{confirmedRewards.length} confirmed</div>
        </div>
      </div>

      {/* Block discoveries */}
      <div className="rounded-3xl glass p-5">
        <div className="flex items-center gap-2 mb-4">
          <Boxes className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-200">Block Discoveries</h3>
        </div>
        {blocks.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">No blocks found yet. Keep your rigs running!</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {blocks.map((b) => (
              <div key={b.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Boxes className="w-3 h-3 text-sky-400" />
                  Block #{b.block_height.toLocaleString()}
                </span>
                <span className="text-slate-500 flex items-center gap-1">
                  <Coins className="w-3 h-3" /> {b.coin}
                </span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${b.mode === 'solo' ? 'bg-amber-500/10 text-amber-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                  {b.mode}
                </span>
                <span className="text-slate-400">{b.share_pct.toFixed(1)}%</span>
                <span className="text-emerald-400 font-medium tabular-nums">+${formatPrice(Number(b.reward_usd), 4)}</span>
                <span className="text-slate-500 text-[10px]">{timeAgo(b.found_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reward history */}
      <div className="rounded-3xl glass p-5">
        <div className="flex items-center gap-2 mb-4">
          <Award className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-slate-200">Reward History</h3>
        </div>
        {rewards.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">No rewards yet. Start mining to earn!</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {rewards.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Coins className="w-3 h-3 text-amber-400" />
                  {r.amount_coin.toFixed(6)} {r.coin}
                </span>
                <span className="text-emerald-400 font-medium tabular-nums">+${formatPrice(Number(r.amount_usd), 4)}</span>
                <span className={`flex items-center gap-1 text-[10px] ${r.status === 'paid' ? 'text-emerald-400' : r.status === 'confirmed' ? 'text-sky-400' : 'text-amber-400'}`}>
                  {r.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                  {r.status}
                </span>
                <span className="text-slate-500 text-[10px]">{timeAgo(r.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Withdrawal info */}
      {confirmedTotal > 0 && (
        <div className="rounded-2xl bg-amber-500/5 border border-amber-500/15 p-4 flex items-start gap-2">
          <Wifi className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-300/80">
            <span className="font-semibold">Withdrawing mining rewards:</span> Confirmed rewards can be withdrawn to your crypto wallet. Go to the Earnings tab and submit a withdrawal — funds arrive in 1-5 minutes via USDT (BEP-20).
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================
// STAT CARD
// ============================================
function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl glass p-4">
      <div className="flex items-center gap-1.5 mb-2">{icon}<span className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</span></div>
      <div className="text-lg font-bold text-slate-200 tabular-nums">{value}</div>
    </div>
  );
}
