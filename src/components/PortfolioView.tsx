import { useEffect, useState, useMemo } from 'react';
import { supabase, type PortfolioHolding } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useMarketData } from '@/hooks/useMarketData';
import { formatPrice, formatChange } from '@/lib/format';
import { Sparkline, makeSparkSeries } from '@/components/Sparkline';
import { AssetDetailDrawer, type DetailAsset } from '@/components/AssetDetailDrawer';
import {
  Wallet, TrendingUp, TrendingDown, PieChart, Trash2,
  Loader2, ArrowLeft, BarChart3, AlertCircle,
} from 'lucide-react';

const CRYPTO_META: Record<string, { symbol: string; name: string }> = {
  btc: { symbol: 'BTC / USDT', name: 'Bitcoin' },
  eth: { symbol: 'ETH / USDT', name: 'Ethereum' },
  sol: { symbol: 'SOL / USDT', name: 'Solana' },
  xrp: { symbol: 'XRP / USDT', name: 'XRP' },
  doge: { symbol: 'DOGE / USDT', name: 'Dogecoin' },
  ada: { symbol: 'ADA / USDT', name: 'Cardano' },
  avax: { symbol: 'AVAX / USDT', name: 'Avalanche' },
  link: { symbol: 'LINK / USDT', name: 'Chainlink' },
  dot: { symbol: 'DOT / USDT', name: 'Polkadot' },
  matic: { symbol: 'MATIC / USDT', name: 'Polygon' },
  ltc: { symbol: 'LTC / USDT', name: 'Litecoin' },
  bnb: { symbol: 'BNB / USDT', name: 'BNB' },
};

const FOREX_META: Record<string, { symbol: string; name: string }> = {
  eur_usd: { symbol: 'EUR / USD', name: 'Euro / US Dollar' },
  gbp_usd: { symbol: 'GBP / USD', name: 'British Pound / US Dollar' },
  jpy_usd: { symbol: 'JPY / USD', name: 'Japanese Yen / US Dollar' },
  aud_usd: { symbol: 'AUD / USD', name: 'Australian Dollar / US Dollar' },
  cad_usd: { symbol: 'CAD / USD', name: 'Canadian Dollar / US Dollar' },
  chf_usd: { symbol: 'CHF / USD', name: 'Swiss Franc / US Dollar' },
  nzd_usd: { symbol: 'NZD / USD', name: 'New Zealand Dollar / US Dollar' },
};

export function PortfolioView({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const { data } = useMarketData();
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<DetailAsset | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('portfolio_holdings')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data: rows }) => {
        setHoldings((rows as PortfolioHolding[]) ?? []);
        setLoading(false);
      });
  }, [user]);

  const enriched = useMemo(() => {
    return holdings.map((h) => {
      const isCrypto = h.asset_category === 'crypto';
      const cryptoQuote = isCrypto ? data.crypto[h.asset_id] : null;
      const forexQuote = !isCrypto ? data.forex[h.asset_id] : null;
      const currentPrice = cryptoQuote?.usd ?? forexQuote?.rate ?? null;
      const change = cryptoQuote?.change_24h ?? forexQuote?.change_24h ?? 0;
      const costBasis = h.quantity * h.avg_buy_price;
      const marketValue = currentPrice ? h.quantity * currentPrice : 0;
      const pnl = marketValue - costBasis;
      const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
      return { holding: h, currentPrice, change, costBasis, marketValue, pnl, pnlPct };
    });
  }, [holdings, data]);

  const totalValue = enriched.reduce((s, e) => s + e.marketValue, 0);
  const totalCost = enriched.reduce((s, e) => s + e.costBasis, 0);
  const totalPnl = totalValue - totalCost;
  const totalPnlPct = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0;
  const isPositive = totalPnl >= 0;

  async function removeHolding(id: string) {
    const { error } = await supabase.from('portfolio_holdings').delete().eq('id', id);
    if (!error) setHoldings((h) => h.filter((x) => x.id !== id));
  }

  function openDetail(h: PortfolioHolding) {
    const isCrypto = h.asset_category === 'crypto';
    const meta = isCrypto ? CRYPTO_META[h.asset_id] : FOREX_META[h.asset_id];
    const cryptoQuote = isCrypto ? data.crypto[h.asset_id] : null;
    const forexQuote = !isCrypto ? data.forex[h.asset_id] : null;
    const price = cryptoQuote?.usd ?? forexQuote?.rate ?? null;
    const change = cryptoQuote?.change_24h ?? forexQuote?.change_24h ?? 0;
    setSelectedAsset({
      id: h.asset_id,
      symbol: h.asset_symbol,
      name: meta?.name ?? h.asset_symbol,
      category: h.asset_category as 'crypto' | 'forex',
      price,
      change,
      icon: <Wallet className="w-5 h-5 text-emerald-300" />,
      iconBg: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/20',
      badge: 'Portfolio Position',
    });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center gap-2">
        <div className="w-10 h-10 rounded-2xl glass flex items-center justify-center">
          <PieChart className="w-5 h-5 text-emerald-400" />
        </div>
        <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Portfolio</h1>
      </div>

      {/* Summary card */}
      {holdings.length > 0 ? (
        <div className="relative overflow-hidden rounded-3xl glass p-7 animate-fade-in-up">
          <div className={`absolute -right-12 -top-12 w-48 h-48 rounded-full blur-3xl animate-glow-pulse ${isPositive ? 'bg-emerald-500/15' : 'bg-rose-500/15'}`} />
          <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider">Total Value</div>
              <div className="text-3xl font-bold text-slate-100 tabular-nums mt-1">${formatPrice(totalValue)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider">Cost Basis</div>
              <div className="text-2xl font-semibold text-slate-300 tabular-nums mt-1">${formatPrice(totalCost)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider">Total P&L</div>
              <div className={`text-2xl font-bold tabular-nums mt-1 flex items-center gap-1.5 ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isPositive ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                {totalPnl >= 0 ? '+' : ''}${formatPrice(Math.abs(totalPnl))}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider">Return</div>
              <div className={`text-2xl font-bold tabular-nums mt-1 ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatChange(totalPnlPct)}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Holdings list */}
      {holdings.length === 0 ? (
        <div className="text-center py-20 glass rounded-3xl">
          <div className="w-16 h-16 rounded-2xl glass flex items-center justify-center mx-auto mb-4">
            <Wallet className="w-8 h-8 text-slate-500" />
          </div>
          <h3 className="text-base font-semibold text-slate-300 mb-2">No positions yet</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto mb-6">
            Open any market pair and tap "Add Position" to start building your paper portfolio.
          </p>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 text-white text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5"
          >
            <BarChart3 className="w-4 h-4" /> Browse Markets
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {enriched.map((e, i) => {
            const positive = e.pnl >= 0;
            const changePositive = e.change >= 0;
            const series = makeSparkSeries(e.currentPrice ?? 100, e.change, e.holding.asset_id.length * 7);
            return (
              <div
                key={e.holding.id}
                className="group flex items-center gap-3 sm:gap-4 p-4 glass rounded-2xl hover:border-slate-600/60 transition-all duration-300 animate-fade-in-up cursor-pointer"
                style={{ animationDelay: `${i * 50}ms` }}
                onClick={() => openDetail(e.holding)}
              >
                <div className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-slate-700/40 to-slate-800/20 border border-slate-700/40 flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-slate-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-100">{e.holding.asset_symbol}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${changePositive ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'}`}>
                      {formatChange(e.change)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {formatPrice(e.holding.quantity)} units @ ${formatPrice(e.holding.avg_buy_price)}
                  </div>
                </div>
                <div className="hidden sm:block opacity-70">
                  <Sparkline points={series} positive={changePositive} width={64} height={32} />
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold text-sm text-slate-100 tabular-nums">${formatPrice(e.marketValue)}</div>
                  <div className={`text-xs tabular-nums flex items-center gap-0.5 justify-end ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {positive ? '+' : ''}${formatPrice(Math.abs(e.pnl))}
                    <span className="text-slate-600">({formatChange(e.pnlPct)})</span>
                  </div>
                </div>
                <button
                  onClick={(ev) => { ev.stopPropagation(); removeHolding(e.holding.id); }}
                  className="shrink-0 text-slate-600 hover:text-rose-400 transition-colors p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 text-xs text-amber-400/70 justify-center">
        <AlertCircle className="w-3.5 h-3.5" />
        Paper portfolio — simulated positions for educational tracking only.
      </div>

      {selectedAsset && (
        <AssetDetailDrawer
          asset={selectedAsset}
          watched={false}
          onToggleWatch={() => {}}
          onClose={() => setSelectedAsset(null)}
        />
      )}
    </div>
  );
}
