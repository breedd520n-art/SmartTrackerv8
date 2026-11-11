import { useEffect, useState, useCallback, useRef } from 'react';
import { useMarketData } from '@/hooks/useMarketData';
import { generateSignals, type Signal } from '@/lib/signals';
import { formatPrice, formatChange, timeAgo } from '@/lib/format';
import {
  ArrowLeft, TrendingUp, TrendingDown, Zap, Target, ShieldOff,
  Radio, Filter, AlertCircle, Clock, BarChart3, Activity,
  ArrowUpRight, ArrowDownRight, RefreshCw, Flame,
} from 'lucide-react';

type Props = {
  onBack: () => void;
};

type FilterType = 'all' | 'buy' | 'sell' | 'crypto' | 'forex';

export function SignalsDashboard({ onBack }: Props) {
  const { data, loading } = useMarketData();
  const [signals, setSignals] = useState<Signal[]>([]);
  const [filter, setFilter] = useState<FilterType>('all');
  const [refreshing, setRefreshing] = useState(false);
  const initialized = useRef(false);

  const refresh = useCallback(() => {
    if (loading) return;
    setRefreshing(true);
    const newSigs = generateSignals(data, 6);
    setSignals((prev) => [...newSigs, ...prev].slice(0, 50));
    setTimeout(() => setRefreshing(false), 600);
  }, [data, loading]);

  useEffect(() => {
    if (loading || initialized.current) return;
    initialized.current = true;
    const sigs = generateSignals(data, 6);
    setSignals(sigs);

    // Auto-generate new signals periodically
    const interval = setInterval(() => {
      const s = generateSignals(data, 2);
      setSignals((prev) => [...s, ...prev].slice(0, 50));
    }, 45_000);

    return () => clearInterval(interval);
  }, [data, loading]);

  const filtered = signals.filter((s) => {
    if (filter === 'buy') return s.side === 'BUY';
    if (filter === 'sell') return s.side === 'SELL';
    if (filter === 'crypto') return s.category === 'crypto';
    if (filter === 'forex') return s.category === 'forex';
    return true;
  });

  const activeCount = signals.filter((s) => s.status === 'active').length;
  const buyCount = signals.filter((s) => s.side === 'BUY').length;
  const sellCount = signals.filter((s) => s.side === 'SELL').length;
  const avgConfidence = signals.length > 0
    ? Math.round(signals.reduce((sum, s) => sum + s.confidence, 0) / signals.length)
    : 0;

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl glass p-7 animate-fade-in-up">
        <div className="absolute -right-12 -top-12 w-52 h-52 bg-emerald-500/15 rounded-full blur-3xl animate-glow-pulse" />
        <div className="absolute -left-8 -bottom-12 w-40 h-40 bg-amber-500/10 rounded-full blur-3xl animate-glow-pulse" style={{ animationDelay: '2s' }} />
        <div className="relative">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Live Signals</span>
              </div>
              <h1 className="text-2xl font-bold text-slate-100">Trading Signals</h1>
              <p className="text-sm text-slate-400 mt-1">Entry, Take Profit & Stop Loss levels with risk/reward analysis</p>
            </div>
            <button
              onClick={refresh}
              disabled={refreshing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl glass text-sm font-medium text-slate-300 hover:text-emerald-400 transition-all duration-200 hover:border-emerald-500/30"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-1">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Active</span>
              </div>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">{activeCount}</div>
            </div>
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Buy Signals</span>
              </div>
              <div className="text-2xl font-bold text-emerald-400 tabular-nums">{buyCount}</div>
            </div>
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-1">
                <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Sell Signals</span>
              </div>
              <div className="text-2xl font-bold text-rose-400 tabular-nums">{sellCount}</div>
            </div>
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-1">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[10px] uppercase tracking-wider text-slate-500">Avg Confidence</span>
              </div>
              <div className="text-2xl font-bold text-amber-400 tabular-nums">{avgConfidence}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-slate-500 shrink-0" />
        {([
          { key: 'all', label: 'All Signals' },
          { key: 'buy', label: 'Buy' },
          { key: 'sell', label: 'Sell' },
          { key: 'crypto', label: 'Crypto' },
          { key: 'forex', label: 'Forex' },
        ] as { key: FilterType; label: string }[]).map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all duration-200 ${
              filter === f.key
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'glass text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Signal cards */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl glass p-12 text-center animate-fade-in-up">
          <Radio className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-sm text-slate-500">No signals yet — they appear automatically as market data updates.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((sig, i) => (
            <SignalCard key={sig.id} signal={sig} delay={i * 50} />
          ))}
        </div>
      )}

      {/* Disclaimer */}
      <div className="flex items-center gap-1.5 text-xs text-amber-400/70 justify-center pb-2">
        <AlertCircle className="w-3.5 h-3.5" />
        Educational signals only — not financial advice. Always do your own research.
      </div>
    </div>
  );
}

function SignalCard({ signal, delay }: { signal: Signal; delay: number }) {
  const isBuy = signal.side === 'BUY';
  const decimals = signal.category === 'forex' ? 4 : 2;
  const tp1Pct = signal.entry && signal.takeProfit1
    ? ((signal.takeProfit1 - signal.entry) / signal.entry) * 100
    : null;
  const tp2Pct = signal.entry && signal.takeProfit2
    ? ((signal.takeProfit2 - signal.entry) / signal.entry) * 100
    : null;
  const tp3Pct = signal.entry && signal.takeProfit3
    ? ((signal.takeProfit3 - signal.entry) / signal.entry) * 100
    : null;
  const slPct = signal.entry && signal.stopLoss
    ? ((signal.stopLoss - signal.entry) / signal.entry) * 100
    : null;

  return (
    <div
      className="rounded-3xl glass p-6 animate-fade-in-up hover:border-slate-700/60 transition-all duration-300"
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* Signal header */}
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
            isBuy ? 'bg-emerald-500/15 border border-emerald-500/25' : 'bg-rose-500/15 border border-rose-500/25'
          }`}>
            {isBuy
              ? <ArrowUpRight className="w-5 h-5 text-emerald-400" />
              : <ArrowDownRight className="w-5 h-5 text-rose-400" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-slate-100">{signal.symbol}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isBuy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
              }`}>
                {signal.side}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/60 text-slate-400 capitalize">
                {signal.category}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">{signal.name}</div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="flex items-center gap-1 justify-end mb-0.5">
            <Flame className="w-3 h-3 text-amber-400" />
            <span className="text-xs font-semibold text-amber-400 tabular-nums">{signal.confidence}%</span>
          </div>
          <div className="text-[10px] text-slate-500 flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            {timeAgo(new Date(signal.createdAt).toISOString())}
          </div>
        </div>
      </div>

      {/* Entry price */}
      <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs text-slate-400">Entry Price</span>
          </div>
          <span className="text-lg font-bold text-slate-100 tabular-nums">
            ${formatPrice(signal.entry, decimals)}
          </span>
        </div>
      </div>

      {/* TP / SL Grid */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        {/* Take Profit levels */}
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center gap-1.5 mb-3">
            <Target className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-xs font-semibold text-emerald-400">Take Profit</span>
          </div>
          <div className="space-y-2.5">
            {[
              { label: 'TP1', value: signal.takeProfit1, pct: tp1Pct },
              { label: 'TP2', value: signal.takeProfit2, pct: tp2Pct },
              { label: 'TP3', value: signal.takeProfit3, pct: tp3Pct },
            ].map((tp) => (
              <div key={tp.label} className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-medium">{tp.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-300 tabular-nums">${formatPrice(tp.value, decimals)}</span>
                  {tp.pct !== null && (
                    <span className="text-[10px] text-emerald-400 tabular-nums">
                      {tp.pct >= 0 ? '+' : ''}{tp.pct.toFixed(2)}%
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stop Loss */}
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center gap-1.5 mb-3">
            <ShieldOff className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-xs font-semibold text-rose-400">Stop Loss</span>
          </div>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">SL</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300 tabular-nums">${formatPrice(signal.stopLoss, decimals)}</span>
                {slPct !== null && (
                  <span className="text-[10px] text-rose-400 tabular-nums">
                    {slPct >= 0 ? '+' : ''}{slPct.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-rose-500/10">
              <span className="text-[11px] text-slate-400 font-medium">Risk/Reward</span>
              <span className="text-xs font-bold text-slate-200 tabular-nums">
                1:{signal.riskRewardRatio ?? '--'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">Confidence</span>
              <div className="flex items-center gap-1.5">
                <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${isBuy ? 'bg-emerald-400' : 'bg-rose-400'}`}
                    style={{ width: `${signal.confidence}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400 tabular-nums">{signal.confidence}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Signal note */}
      <div className="flex items-start gap-2 text-xs text-slate-400 px-1">
        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
        <span className="leading-relaxed">{signal.note}</span>
      </div>
    </div>
  );
}
