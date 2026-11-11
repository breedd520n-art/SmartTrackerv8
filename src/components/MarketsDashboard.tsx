import { useEffect, useMemo, useState } from 'react';
import { useMarketData } from '@/hooks/useMarketData';
import { Sparkline, makeSparkSeries } from '@/components/Sparkline';
import { ReferralCard } from '@/components/ReferralCard';
import { SignalPopup } from '@/components/SignalPopup';
import { AssetDetailDrawer, type DetailAsset } from '@/components/AssetDetailDrawer';
import { generateSignals, type Signal } from '@/lib/signals';
import { formatPrice, formatChange, timeAgo } from '@/lib/format';
import {
  Bitcoin, DollarSign, Banknote, Layers, Search, Star, Zap,
  TrendingUp, TrendingDown, Radio, X, AlertCircle, Flame,
  ArrowUpRight, ArrowDownRight, BarChart3, Globe,
} from 'lucide-react';

type Asset = {
  id: string;
  symbol: string;
  name: string;
  category: 'crypto' | 'forex' | 'stocks' | 'commodities';
  price: number | null;
  change: number;
  icon: React.ReactNode;
  iconBg: string;
  badge: string;
};

const CRYPTO_META: Record<string, { symbol: string; name: string; icon: React.ReactNode; iconBg: string }> = {
  btc: { symbol: 'BTC / USDT', name: 'Bitcoin', icon: <Bitcoin className="w-5 h-5 text-amber-300" />, iconBg: 'from-amber-500/20 to-orange-500/10 border-amber-500/20' },
  eth: { symbol: 'ETH / USDT', name: 'Ethereum', icon: <Layers className="w-5 h-5 text-sky-300" />, iconBg: 'from-sky-500/20 to-blue-500/10 border-sky-500/20' },
  sol: { symbol: 'SOL / USDT', name: 'Solana', icon: <Zap className="w-5 h-5 text-fuchsia-300" />, iconBg: 'from-fuchsia-500/20 to-purple-500/10 border-fuchsia-500/20' },
  xrp: { symbol: 'XRP / USDT', name: 'XRP', icon: <DollarSign className="w-5 h-5 text-cyan-300" />, iconBg: 'from-cyan-500/20 to-teal-500/10 border-cyan-500/20' },
  doge: { symbol: 'DOGE / USDT', name: 'Dogecoin', icon: <Zap className="w-5 h-5 text-yellow-300" />, iconBg: 'from-yellow-500/20 to-amber-500/10 border-yellow-500/20' },
  ada: { symbol: 'ADA / USDT', name: 'Cardano', icon: <Layers className="w-5 h-5 text-blue-300" />, iconBg: 'from-blue-500/20 to-indigo-500/10 border-blue-500/20' },
  avax: { symbol: 'AVAX / USDT', name: 'Avalanche', icon: <Zap className="w-5 h-5 text-rose-300" />, iconBg: 'from-rose-500/20 to-red-500/10 border-rose-500/20' },
  link: { symbol: 'LINK / USDT', name: 'Chainlink', icon: <Layers className="w-5 h-5 text-blue-400" />, iconBg: 'from-blue-600/20 to-blue-500/10 border-blue-600/20' },
  dot: { symbol: 'DOT / USDT', name: 'Polkadot', icon: <Layers className="w-5 h-5 text-pink-300" />, iconBg: 'from-pink-500/20 to-rose-500/10 border-pink-500/20' },
  matic: { symbol: 'MATIC / USDT', name: 'Polygon', icon: <Layers className="w-5 h-5 text-purple-300" />, iconBg: 'from-purple-500/20 to-violet-500/10 border-purple-500/20' },
  ltc: { symbol: 'LTC / USDT', name: 'Litecoin', icon: <Bitcoin className="w-5 h-5 text-slate-300" />, iconBg: 'from-slate-400/20 to-slate-500/10 border-slate-400/20' },
  bnb: { symbol: 'BNB / USDT', name: 'BNB', icon: <Zap className="w-5 h-5 text-yellow-400" />, iconBg: 'from-yellow-600/20 to-amber-600/10 border-yellow-600/20' },
};

const FOREX_META: Record<string, { symbol: string; name: string; icon: React.ReactNode; iconBg: string }> = {
  eur_usd: { symbol: 'EUR / USD', name: 'Euro / US Dollar', icon: <DollarSign className="w-5 h-5 text-emerald-300" />, iconBg: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/20' },
  gbp_usd: { symbol: 'GBP / USD', name: 'British Pound / US Dollar', icon: <Banknote className="w-5 h-5 text-teal-300" />, iconBg: 'from-teal-500/20 to-cyan-500/10 border-teal-500/20' },
  jpy_usd: { symbol: 'JPY / USD', name: 'Japanese Yen / US Dollar', icon: <DollarSign className="w-5 h-5 text-rose-300" />, iconBg: 'from-rose-500/20 to-pink-500/10 border-rose-500/20' },
  aud_usd: { symbol: 'AUD / USD', name: 'Australian Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-blue-300" />, iconBg: 'from-blue-500/20 to-sky-500/10 border-blue-500/20' },
  cad_usd: { symbol: 'CAD / USD', name: 'Canadian Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-orange-300" />, iconBg: 'from-orange-500/20 to-red-500/10 border-orange-500/20' },
  chf_usd: { symbol: 'CHF / USD', name: 'Swiss Franc / US Dollar', icon: <DollarSign className="w-5 h-5 text-red-300" />, iconBg: 'from-red-500/20 to-rose-500/10 border-red-500/20' },
  nzd_usd: { symbol: 'NZD / USD', name: 'New Zealand Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-green-300" />, iconBg: 'from-green-500/20 to-emerald-500/10 border-green-500/20' },
};

export function MarketsDashboard() {
  const { data, loading, usingFallback } = useMarketData();
  const [tab, setTab] = useState<'crypto' | 'forex' | 'stocks' | 'commodities'>('crypto');
  const [query, setQuery] = useState('');
  const [watchlist, setWatchlist] = useState<string[]>(['btc', 'eur_usd']);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [activeSignal, setActiveSignal] = useState<Signal | null>(null);
  const [signalHistory, setSignalHistory] = useState<Signal[]>([]);
  const [showSignalPanel, setShowSignalPanel] = useState(false);

  function toggleWatch(id: string) {
    setWatchlist((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  }

  useEffect(() => {
    if (loading) return;
    const sigs = generateSignals(data, 1);
    if (sigs[0]) {
      setActiveSignal(sigs[0]);
      setSignalHistory((h) => [sigs[0], ...h].slice(0, 20));
    }
    const interval = setInterval(() => {
      const s = generateSignals(data, 1);
      if (s[0]) {
        setActiveSignal(s[0]);
        setSignalHistory((h) => [s[0], ...h].slice(0, 20));
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, [data, loading]);

  const assets: Asset[] = useMemo(() => {
    const list: Asset[] = [];
    for (const [id, meta] of Object.entries(CRYPTO_META)) {
      const q = data.crypto[id];
      if (q) {
        list.push({
          id, symbol: meta.symbol, name: meta.name, category: 'crypto',
          price: q.usd, change: q.change_24h,
          icon: meta.icon, iconBg: meta.iconBg,
          badge: id === 'btc' ? 'Highest Rewards Engine' : 'Live Trade Enabled',
        });
      }
    }
    for (const [id, meta] of Object.entries(FOREX_META)) {
      const q = data.forex[id];
      if (q) {
        list.push({
          id, symbol: meta.symbol, name: meta.name, category: 'forex',
          price: q.rate, change: q.change_24h,
          icon: meta.icon, iconBg: meta.iconBg,
          badge: 'Live Trade Enabled',
        });
      }
    }
    return list;
  }, [data]);

  const filtered = assets.filter(
    (a) =>
      a.category === tab &&
      (query === '' ||
        a.symbol.toLowerCase().includes(query.toLowerCase()) ||
        a.name.toLowerCase().includes(query.toLowerCase()))
  );

  const watched = assets.filter((a) => watchlist.includes(a.id));

  // Top movers — biggest gainers and losers across all assets
  const sortedByChange = [...assets].sort((a, b) => b.change - a.change);
  const topGainers = sortedByChange.slice(0, 3);
  const topLosers = sortedByChange.slice(-3).reverse();

  // Market stats
  const cryptoCount = assets.filter((a) => a.category === 'crypto').length;
  const forexCount = assets.filter((a) => a.category === 'forex').length;
  const gainersCount = assets.filter((a) => a.change >= 0).length;
  const losersCount = assets.filter((a) => a.change < 0).length;

  function openDetail(asset: Asset) {
    setSelectedAsset(asset);
  }

  return (
    <div className="space-y-7">
      {activeSignal && <SignalPopup signal={activeSignal} onClose={() => setActiveSignal(null)} />}

      {/* Page title */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Live Markets</h1>
          <p className="text-sm text-slate-400 mt-0.5">Real-time prices across {cryptoCount + forexCount} pairs, refreshed every 60 seconds.</p>
        </div>
        <button
          onClick={() => setShowSignalPanel((s) => !s)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl glass text-sm font-medium text-slate-300 hover:text-emerald-400 transition-all duration-200 hover:border-emerald-500/30"
        >
          <Radio className="w-4 h-4 text-emerald-400" />
          Signals
          {signalHistory.length > 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">{signalHistory.length}</span>
          )}
        </button>
      </div>

      {/* Market stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatChip icon={<Globe className="w-3.5 h-3.5" />} label="Total Pairs" value={`${cryptoCount + forexCount}`} />
        <StatChip icon={<BarChart3 className="w-3.5 h-3.5 text-emerald-400" />} label="Gainers" value={`${gainersCount}`} positive />
        <StatChip icon={<BarChart3 className="w-3.5 h-3.5 text-rose-400" />} label="Losers" value={`${losersCount}`} negative />
        <StatChip icon={<Flame className="w-3.5 h-3.5 text-amber-400" />} label="Watchlist" value={`${watched.length}`} />
      </div>

      {/* Top movers */}
      <div className="grid sm:grid-cols-2 gap-4">
        <MoversCard title="Top Gainers" assets={topGainers} onClick={openDetail} positive />
        <MoversCard title="Top Losers" assets={topLosers} onClick={openDetail} />
      </div>

      {/* Referral card on home */}
      <ReferralCard />

      {/* Signal history panel */}
      {showSignalPanel && (
        <div className="rounded-3xl glass p-6 animate-fade-in-up">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-200">Recent Signals</h3>
            </div>
            <button onClick={() => setShowSignalPanel(false)} className="text-slate-500 hover:text-slate-200">
              <X className="w-4 h-4" />
            </button>
          </div>
          {signalHistory.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">No signals yet — they appear automatically as market data updates.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {signalHistory.map((sig) => {
                const isBuy = sig.side === 'BUY';
                return (
                  <div key={sig.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800/60">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isBuy ? 'bg-emerald-500/15' : 'bg-rose-500/15'}`}>
                      {isBuy ? <TrendingUp className="w-4 h-4 text-emerald-400" /> : <TrendingDown className="w-4 h-4 text-rose-400" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">{sig.symbol}</span>
                        <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${isBuy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                          {sig.side}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{sig.note}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs text-slate-400 tabular-nums">{sig.confidence}%</div>
                      <div className="text-[10px] text-slate-600">{timeAgo(new Date(sig.createdAt).toISOString())}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-xs text-amber-400/70 mt-3">
            <AlertCircle className="w-3.5 h-3.5" />
            Educational signals only — not financial advice.
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative group">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ticker, forex cross, or crypto pair..."
          className="w-full pl-11 pr-4 py-3.5 glass rounded-2xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/40 transition-all duration-200"
        />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 glass rounded-2xl w-fit overflow-x-auto">
        {(['crypto', 'forex', 'stocks', 'commodities'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2.5 rounded-xl text-sm font-medium capitalize transition-all duration-300 ${
              tab === t
                ? 'bg-gradient-to-r from-emerald-500 to-blue-500 text-white shadow-lg shadow-emerald-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Watchlist section */}
      {watched.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            <h3 className="text-sm font-semibold text-slate-300">My Watchlist</h3>
            <span className="text-xs text-slate-600">({watched.length})</span>
          </div>
          <div className="space-y-3">
            {watched.map((a, i) => (
              <AssetRow key={a.id} asset={a} watched onToggleWatch={() => toggleWatch(a.id)} index={i} onClick={() => openDetail(a)} />
            ))}
          </div>
        </div>
      )}

      {/* Category list */}
      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-3">
          {tab === 'crypto' ? 'Cryptocurrency' : tab === 'forex' ? 'Forex Pairs' : tab === 'stocks' ? 'Stocks' : 'Commodities'}
          <span className="text-xs text-slate-600 ml-2">
            {tab === 'crypto' || tab === 'forex' ? `${filtered.length} pairs` : ''}
          </span>
        </h3>
        {tab === 'stocks' || tab === 'commodities' ? (
          <div className="text-center py-16 text-slate-500 text-sm border border-dashed border-slate-800/60 rounded-2xl glass">
            {tab === 'stocks'
              ? 'Stock tickers coming soon — upgrade to Premium for early access.'
              : 'Commodities tracking (Gold, Silver, Oil) is on the roadmap.'}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-500 text-sm">No assets match your search.</div>
        ) : (
          <div className="space-y-3">
            {filtered.map((a, i) => (
              <AssetRow key={a.id} asset={a} watched={watchlist.includes(a.id)} onToggleWatch={() => toggleWatch(a.id)} index={i} onClick={() => openDetail(a)} />
            ))}
          </div>
        )}
      </div>

      {/* Status footer */}
      <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${loading ? 'bg-amber-400 animate-pulse' : usingFallback ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
          {loading ? 'Fetching live data...' : usingFallback ? 'Demo data (live API rate-limited)' : 'Live • refreshing every 60s'}
        </span>
        {data.updated && <span>FX updated {timeAgo(data.updated)}</span>}
      </div>

      {/* Detail drawer */}
      {selectedAsset && (
        <AssetDetailDrawer
          asset={selectedAsset}
          watched={watchlist.includes(selectedAsset.id)}
          onToggleWatch={() => toggleWatch(selectedAsset.id)}
          onClose={() => setSelectedAsset(null)}
        />
      )}
    </div>
  );
}

function StatChip({ icon, label, value, positive, negative }: { icon: React.ReactNode; label: string; value: string; positive?: boolean; negative?: boolean }) {
  return (
    <div className="glass rounded-xl p-3 flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-lg bg-slate-800/40 flex items-center justify-center">{icon}</div>
      <div>
        <div className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</div>
        <div className={`text-sm font-bold tabular-nums ${positive ? 'text-emerald-400' : negative ? 'text-rose-400' : 'text-slate-200'}`}>{value}</div>
      </div>
    </div>
  );
}

function MoversCard({ title, assets, onClick, positive }: { title: string; assets: Asset[]; onClick: (a: Asset) => void; positive?: boolean }) {
  return (
    <div className="rounded-2xl glass p-4 animate-fade-in-up">
      <div className="flex items-center gap-2 mb-3">
        {positive ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : <ArrowDownRight className="w-4 h-4 text-rose-400" />}
        <h4 className="text-sm font-semibold text-slate-200">{title}</h4>
      </div>
      <div className="space-y-2">
        {assets.map((a) => {
          const pos = a.change >= 0;
          return (
            <button
              key={a.id}
              onClick={() => onClick(a)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-800/40 transition-all duration-200 text-left"
            >
              <div className={`shrink-0 w-8 h-8 rounded-lg bg-gradient-to-br ${a.iconBg} border flex items-center justify-center`}>
                <span className="scale-75">{a.icon}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-slate-200 truncate">{a.symbol}</div>
                <div className="text-[10px] text-slate-500 truncate">{a.name}</div>
              </div>
              <div className={`text-xs font-bold tabular-nums ${pos ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatChange(a.change)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AssetRow({ asset, watched, onToggleWatch, index, onClick }: { asset: Asset; watched: boolean; onToggleWatch: () => void; index: number; onClick: () => void }) {
  const decimals = asset.category === 'forex' ? 4 : 2;
  const positive = asset.change >= 0;
  const series = makeSparkSeries(asset.price ?? 100, asset.change, asset.id.length * 7);

  return (
    <div
      className="group flex items-center gap-3 sm:gap-4 p-4 glass rounded-2xl hover:border-slate-600/60 hover:shadow-xl hover:shadow-emerald-500/5 transition-all duration-300 animate-fade-in-up cursor-pointer"
      style={{ animationDelay: `${index * 50}ms` }}
      onClick={onClick}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onToggleWatch(); }}
        className="shrink-0 text-slate-600 hover:text-amber-400 transition-colors duration-200 hover:scale-110"
      >
        <Star className={`w-4 h-4 ${watched ? 'fill-amber-400 text-amber-400' : ''}`} />
      </button>
      <div className={`shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br ${asset.iconBg} border flex items-center justify-center`}>
        {asset.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm text-slate-100">{asset.symbol}</span>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${positive ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border border-rose-500/20'}`}>
            {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {formatChange(asset.change)}
          </span>
        </div>
        <div className="text-xs text-slate-500 truncate mt-0.5">{asset.name} • {asset.badge}</div>
      </div>
      <div className="shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
        <Sparkline points={series} positive={positive} width={72} height={36} />
      </div>
      <div className="text-right shrink-0">
        <div className="font-semibold text-sm sm:text-base text-slate-100 tabular-nums">
          {asset.category === 'forex' ? '' : '$'}{formatPrice(asset.price, decimals)}
        </div>
      </div>
    </div>
  );
}
