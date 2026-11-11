import { useEffect, useMemo, useState, useCallback } from 'react';
import { supabase, type TradeRecord, type PortfolioHolding } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useMarketData, type MarketData } from '@/hooks/useMarketData';
import { CandlestickChart, generateCandles } from '@/components/CandlestickChart';
import { formatPrice, formatChange, timeAgo } from '@/lib/format';
import {
  Bitcoin, DollarSign, Banknote, Layers, Zap, ArrowLeft,
  TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight,
  Loader2, AlertCircle, BookOpen, Wallet, Clock, ChevronDown,
  ArrowRight, Shield, Rocket, ShieldCheck,
} from 'lucide-react';

type TerminalAsset = {
  id: string;
  symbol: string;
  name: string;
  category: 'crypto' | 'forex';
  price: number | null;
  change: number;
  icon: React.ReactNode;
  iconBg: string;
};

const CRYPTO_ASSETS: { id: string; symbol: string; name: string; icon: React.ReactNode; iconBg: string }[] = [
  { id: 'btc', symbol: 'BTC / USDT', name: 'Bitcoin', icon: <Bitcoin className="w-5 h-5 text-amber-300" />, iconBg: 'from-amber-500/20 to-orange-500/10 border-amber-500/20' },
  { id: 'eth', symbol: 'ETH / USDT', name: 'Ethereum', icon: <Layers className="w-5 h-5 text-sky-300" />, iconBg: 'from-sky-500/20 to-blue-500/10 border-sky-500/20' },
  { id: 'sol', symbol: 'SOL / USDT', name: 'Solana', icon: <Zap className="w-5 h-5 text-fuchsia-300" />, iconBg: 'from-fuchsia-500/20 to-purple-500/10 border-fuchsia-500/20' },
  { id: 'xrp', symbol: 'XRP / USDT', name: 'XRP', icon: <DollarSign className="w-5 h-5 text-cyan-300" />, iconBg: 'from-cyan-500/20 to-teal-500/10 border-cyan-500/20' },
  { id: 'doge', symbol: 'DOGE / USDT', name: 'Dogecoin', icon: <Zap className="w-5 h-5 text-yellow-300" />, iconBg: 'from-yellow-500/20 to-amber-500/10 border-yellow-500/20' },
  { id: 'ada', symbol: 'ADA / USDT', name: 'Cardano', icon: <Layers className="w-5 h-5 text-blue-300" />, iconBg: 'from-blue-500/20 to-indigo-500/10 border-blue-500/20' },
  { id: 'avax', symbol: 'AVAX / USDT', name: 'Avalanche', icon: <Zap className="w-5 h-5 text-rose-300" />, iconBg: 'from-rose-500/20 to-red-500/10 border-rose-500/20' },
  { id: 'link', symbol: 'LINK / USDT', name: 'Chainlink', icon: <Layers className="w-5 h-5 text-blue-400" />, iconBg: 'from-blue-600/20 to-blue-500/10 border-blue-600/20' },
  { id: 'dot', symbol: 'DOT / USDT', name: 'Polkadot', icon: <Layers className="w-5 h-5 text-pink-300" />, iconBg: 'from-pink-500/20 to-rose-500/10 border-pink-500/20' },
  { id: 'matic', symbol: 'MATIC / USDT', name: 'Polygon', icon: <Layers className="w-5 h-5 text-purple-300" />, iconBg: 'from-purple-500/20 to-violet-500/10 border-purple-500/20' },
  { id: 'ltc', symbol: 'LTC / USDT', name: 'Litecoin', icon: <Bitcoin className="w-5 h-5 text-slate-300" />, iconBg: 'from-slate-400/20 to-slate-500/10 border-slate-400/20' },
  { id: 'bnb', symbol: 'BNB / USDT', name: 'BNB', icon: <Zap className="w-5 h-5 text-yellow-400" />, iconBg: 'from-yellow-600/20 to-amber-600/10 border-yellow-600/20' },
];

const FOREX_ASSETS: { id: string; symbol: string; name: string; icon: React.ReactNode; iconBg: string }[] = [
  { id: 'eur_usd', symbol: 'EUR / USD', name: 'Euro / US Dollar', icon: <DollarSign className="w-5 h-5 text-emerald-300" />, iconBg: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/20' },
  { id: 'gbp_usd', symbol: 'GBP / USD', name: 'British Pound / US Dollar', icon: <Banknote className="w-5 h-5 text-teal-300" />, iconBg: 'from-teal-500/20 to-cyan-500/10 border-teal-500/20' },
  { id: 'jpy_usd', symbol: 'JPY / USD', name: 'Japanese Yen / US Dollar', icon: <DollarSign className="w-5 h-5 text-rose-300" />, iconBg: 'from-rose-500/20 to-pink-500/10 border-rose-500/20' },
  { id: 'aud_usd', symbol: 'AUD / USD', name: 'Australian Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-blue-300" />, iconBg: 'from-blue-500/20 to-sky-500/10 border-blue-500/20' },
  { id: 'cad_usd', symbol: 'CAD / USD', name: 'Canadian Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-orange-300" />, iconBg: 'from-orange-500/20 to-red-500/10 border-orange-500/20' },
  { id: 'chf_usd', symbol: 'CHF / USD', name: 'Swiss Franc / US Dollar', icon: <DollarSign className="w-5 h-5 text-red-300" />, iconBg: 'from-red-500/20 to-rose-500/10 border-red-500/20' },
  { id: 'nzd_usd', symbol: 'NZD / USD', name: 'New Zealand Dollar / US Dollar', icon: <DollarSign className="w-5 h-5 text-green-300" />, iconBg: 'from-green-500/20 to-emerald-500/10 border-green-500/20' },
];

const ALL_ASSETS = [...CRYPTO_ASSETS, ...FOREX_ASSETS];

function getPrice(data: MarketData, id: string, category: 'crypto' | 'forex'): number | null {
  if (category === 'crypto') return data.crypto[id]?.usd ?? null;
  return data.forex[id]?.rate ?? null;
}

function getChange(data: MarketData, id: string, category: 'crypto' | 'forex'): number {
  if (category === 'crypto') return data.crypto[id]?.change_24h ?? 0;
  return data.forex[id]?.change_24h ?? 0;
}

export function TradingTerminal({ onBack, onNavigateHub }: { onBack: () => void; onNavigateHub: () => void }) {
  const { user } = useAuth();
  const { data, loading } = useMarketData();
  const [selectedId, setSelectedId] = useState('btc');
  const [showAssetMenu, setShowAssetMenu] = useState(false);
  const [timeframe, setTimeframe] = useState<15 | 60 | 240>(15);
  const [candleCount, setCandleCount] = useState(40);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [holdings, setHoldings] = useState<PortfolioHolding[]>([]);

  // Order form
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [amount, setAmount] = useState('');
  const [limitPrice, setLimitPrice] = useState('');
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMsg, setOrderMsg] = useState<string | null>(null);

  // Simulated account balance
  const PAPER_BALANCE = 100000;

  const selectedAsset = useMemo<TerminalAsset>(() => {
    const meta = ALL_ASSETS.find((a) => a.id === selectedId) ?? CRYPTO_ASSETS[0];
    const category = FOREX_ASSETS.some((a) => a.id === selectedId) ? 'forex' : 'crypto';
    return {
      ...meta,
      category,
      price: getPrice(data, selectedId, category),
      change: getChange(data, selectedId, category),
    };
  }, [selectedId, data]);

  const decimals = selectedAsset.category === 'forex' ? 4 : 2;
  const currentPrice = selectedAsset.price ?? 0;

  const candles = useMemo(
    () => generateCandles(currentPrice, selectedAsset.change, selectedAsset.id.length * 7, candleCount),
    [currentPrice, selectedAsset.change, selectedAsset.id, candleCount]
  );

  // Simulated order book
  const orderBook = useMemo(() => {
    const asks: { price: number; size: number; total: number }[] = [];
    const bids: { price: number; size: number; total: number }[] = [];
    let askTotal = 0;
    let bidTotal = 0;
    const spread = currentPrice * 0.0002;
    for (let i = 0; i < 12; i++) {
      const askPrice = currentPrice + spread + (i * currentPrice * 0.0003);
      const bidPrice = currentPrice - spread - (i * currentPrice * 0.0003);
      const askSize = Math.random() * 5 + 0.5;
      const bidSize = Math.random() * 5 + 0.5;
      askTotal += askSize;
      bidTotal += bidSize;
      asks.push({ price: askPrice, size: askSize, total: askTotal });
      bids.push({ price: bidPrice, size: bidSize, total: bidTotal });
    }
    return { asks: asks.reverse(), bids };
  }, [currentPrice]);

  // Load trades + holdings
  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('trade_history').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
      supabase.from('portfolio_holdings').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    ]).then(([{ data: t }, { data: h }]) => {
      setTrades((t as TradeRecord[]) ?? []);
      setHoldings((h as PortfolioHolding[]) ?? []);
    });
  }, [user]);

  const placeOrder = useCallback(async () => {
    if (!user || !amount) return;
    setOrderBusy(true);
    setOrderMsg(null);

    const qty = parseFloat(amount);
    if (qty <= 0) {
      setOrderMsg('Enter a valid amount.');
      setOrderBusy(false);
      return;
    }

    const fillPrice = orderType === 'limit' && limitPrice ? parseFloat(limitPrice) : currentPrice;
    if (fillPrice <= 0) {
      setOrderMsg('Invalid price.');
      setOrderBusy(false);
      return;
    }

    const totalValue = qty * fillPrice;

    // For sells, check if user has a holding with enough quantity
    if (orderSide === 'sell') {
      const holding = holdings.find((h) => h.asset_id === selectedId);
      if (!holding || holding.quantity < qty) {
        setOrderMsg('Insufficient position to sell.');
        setOrderBusy(false);
        return;
      }
    }

    const { error } = await supabase.from('trade_history').insert({
      user_id: user.id,
      asset_id: selectedId,
      asset_symbol: selectedAsset.symbol,
      side: orderSide,
      order_type: orderType,
      quantity: qty,
      price: fillPrice,
      total_value: totalValue,
      status: 'filled',
    });

    if (error) {
      setOrderMsg(`Error: ${error.message}`);
    } else {
      setOrderMsg(`${orderSide === 'buy' ? 'Buy' : 'Sell'} order filled: ${qty} ${selectedAsset.symbol.split(' ')[0]} @ ${selectedAsset.category === 'forex' ? '' : '$'}${formatPrice(fillPrice, decimals)}`);

      // Update or create portfolio holding
      if (orderSide === 'buy') {
        const existing = holdings.find((h) => h.asset_id === selectedId);
        if (existing) {
          const newQty = existing.quantity + qty;
          const newAvg = (existing.quantity * existing.avg_buy_price + qty * fillPrice) / newQty;
          await supabase.from('portfolio_holdings').update({
            quantity: newQty,
            avg_buy_price: newAvg,
          }).eq('id', existing.id);
        } else {
          await supabase.from('portfolio_holdings').insert({
            user_id: user.id,
            asset_id: selectedId,
            asset_symbol: selectedAsset.symbol,
            asset_category: selectedAsset.category,
            quantity: qty,
            avg_buy_price: fillPrice,
          });
        }
      } else {
        const existing = holdings.find((h) => h.asset_id === selectedId);
        if (existing) {
          const newQty = existing.quantity - qty;
          if (newQty <= 0.00000001) {
            await supabase.from('portfolio_holdings').delete().eq('id', existing.id);
          } else {
            await supabase.from('portfolio_holdings').update({ quantity: newQty }).eq('id', existing.id);
          }
        }
      }

      // Refresh data
      const [{ data: t }, { data: h }] = await Promise.all([
        supabase.from('trade_history').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
        supabase.from('portfolio_holdings').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      ]);
      setTrades((t as TradeRecord[]) ?? []);
      setHoldings((h as PortfolioHolding[]) ?? []);
      setAmount('');
      setLimitPrice('');
    }
    setOrderBusy(false);
    setTimeout(() => setOrderMsg(null), 4000);
  }, [user, amount, orderType, orderSide, currentPrice, limitPrice, selectedId, selectedAsset, holdings, decimals]);

  const tickerAssets = useMemo(() => {
    return ALL_ASSETS.map((a) => {
      const category = FOREX_ASSETS.some((x) => x.id === a.id) ? 'forex' : 'crypto';
      return { ...a, category, price: getPrice(data, a.id, category), change: getChange(data, a.id, category) };
    }).filter((a) => a.price !== null);
  }, [data]);

  const currentPosition = holdings.find((h) => h.asset_id === selectedId);
  const positionValue = currentPosition && currentPrice ? currentPosition.quantity * currentPrice : 0;
  const positionCost = currentPosition ? currentPosition.quantity * currentPosition.avg_buy_price : 0;
  const positionPnl = positionValue - positionCost;
  const positionPnlPct = positionCost > 0 ? (positionPnl / positionCost) * 100 : 0;

  const maxBuyQty = currentPrice > 0 ? PAPER_BALANCE / currentPrice : 0;
  const maxSellQty = currentPosition?.quantity ?? 0;

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      {/* Ticker tape */}
      <div className="overflow-hidden rounded-xl glass py-2 relative">
        <div className="flex gap-6 animate-ticker whitespace-nowrap px-4">
          {[...tickerAssets, ...tickerAssets].map((a, i) => {
            const pos = a.change >= 0;
            const dec = a.category === 'forex' ? 4 : 2;
            return (
              <button
                key={`ticker-${i}`}
                onClick={() => setSelectedId(a.id)}
                className={`flex items-center gap-2 text-xs transition-colors ${selectedId === a.id ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <span className="font-semibold">{a.symbol}</span>
                <span className="tabular-nums text-slate-300">{a.category === 'forex' ? '' : '$'}{formatPrice(a.price, dec)}</span>
                <span className={`tabular-nums ${pos ? 'text-emerald-400' : 'text-rose-400'}`}>{formatChange(a.change)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart header + asset selector */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="relative">
          <button
            onClick={() => setShowAssetMenu((s) => !s)}
            className="flex items-center gap-3 glass rounded-2xl p-3 hover:border-slate-600/60 transition-all"
          >
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${selectedAsset.iconBg} border flex items-center justify-center`}>
              {selectedAsset.icon}
            </div>
            <div className="text-left">
              <div className="font-bold text-sm text-slate-100">{selectedAsset.symbol}</div>
              <div className="text-xs text-slate-500">{selectedAsset.name}</div>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-500" />
          </button>
          {showAssetMenu && (
            <div className="absolute top-full mt-2 left-0 z-50 glass rounded-2xl p-2 max-h-80 overflow-y-auto w-72 shadow-2xl">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-2 py-1.5">Crypto</div>
              {CRYPTO_ASSETS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => { setSelectedId(a.id); setShowAssetMenu(false); }}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors ${selectedId === a.id ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'}`}
                >
                  <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${a.iconBg} border flex items-center justify-center`}>
                    <span className="scale-75">{a.icon}</span>
                  </div>
                  <div className="flex-1 text-left">
                    <div className="text-xs font-semibold text-slate-200">{a.symbol}</div>
                    <div className="text-[10px] text-slate-500">{a.name}</div>
                  </div>
                  <span className="text-xs tabular-nums text-slate-400">{data.crypto[a.id]?.usd ? `$${formatPrice(data.crypto[a.id].usd)}` : '--'}</span>
                </button>
              ))}
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-2 py-1.5 mt-1">Forex</div>
              {FOREX_ASSETS.map((a) => (
                <button
                  key={a.id}
                  onClick={() => { setSelectedId(a.id); setShowAssetMenu(false); }}
                  className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors ${selectedId === a.id ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'}`}
                >
                  <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${a.iconBg} border flex items-center justify-center`}>
                    <span className="scale-75">{a.icon}</span>
                  </div>
                  <div className="flex-1 text-left">
                    <div className="text-xs font-semibold text-slate-200">{a.symbol}</div>
                    <div className="text-[10px] text-slate-500">{a.name}</div>
                  </div>
                  <span className="text-xs tabular-nums text-slate-400">{data.forex[a.id]?.rate ? formatPrice(data.forex[a.id].rate, 4) : '--'}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-2xl font-bold text-slate-100 tabular-nums">
              {selectedAsset.category === 'forex' ? '' : '$'}{formatPrice(currentPrice, decimals)}
            </div>
            <div className={`text-sm font-semibold tabular-nums flex items-center gap-1 justify-end ${selectedAsset.change >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {selectedAsset.change >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {formatChange(selectedAsset.change)}
            </div>
          </div>
        </div>
      </div>

      {/* Timeframe selector */}
      <div className="flex gap-1 p-1 glass rounded-xl w-fit">
        {([15, 60, 240] as const).map((tf) => (
          <button
            key={tf}
            onClick={() => { setTimeframe(tf); setCandleCount(tf === 15 ? 40 : tf === 60 ? 48 : 56); }}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${timeframe === tf ? 'bg-gradient-to-r from-emerald-500 to-blue-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {tf === 15 ? '15m' : tf === 60 ? '1H' : '4H'}
          </button>
        ))}
      </div>

      {/* Main terminal layout */}
      <div className="grid lg:grid-cols-[1fr_320px] gap-4">
        {/* Left: Chart + Order book */}
        <div className="space-y-4">
          {/* Candlestick chart */}
          <div className="glass rounded-2xl p-4 animate-fade-in-up">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <h3 className="text-sm font-semibold text-slate-200">{selectedAsset.symbol} • {timeframe}m Candles</h3>
              </div>
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
            </div>
            <div className="w-full">
              <CandlestickChart candles={candles} width={800} height={300} />
            </div>
          </div>

          {/* Order book */}
          <div className="glass rounded-2xl p-4 animate-fade-in-up" style={{ animationDelay: '80ms' }}>
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-200">Order Book</h3>
              <span className="text-xs text-slate-600">Simulated depth</span>
            </div>
            <div className="grid grid-cols-3 text-[10px] font-semibold uppercase tracking-wider text-slate-600 px-2 mb-1">
              <span>Price</span>
              <span className="text-right">Size</span>
              <span className="text-right">Total</span>
            </div>
            {/* Asks */}
            <div className="space-y-0.5">
              {orderBook.asks.slice(0, 8).map((ask, i) => {
                const maxTotal = orderBook.asks[0].total;
                const pct = (ask.total / maxTotal) * 100;
                return (
                  <div key={`ask-${i}`} className="relative grid grid-cols-3 text-xs py-0.5 px-2 tabular-nums">
                    <div className="absolute inset-y-0 right-0 bg-rose-500/8" style={{ width: `${pct}%` }} />
                    <span className="text-rose-400 relative">{formatPrice(ask.price, decimals)}</span>
                    <span className="text-right text-slate-400 relative">{ask.size.toFixed(4)}</span>
                    <span className="text-right text-slate-500 relative">{ask.total.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
            {/* Spread */}
            <div className="flex items-center justify-between py-2 px-2 my-1 border-y border-slate-800/60">
              <span className="text-xs text-slate-500">Spread</span>
              <span className="text-xs text-slate-300 tabular-nums">{formatPrice(currentPrice * 0.0002, decimals)}</span>
            </div>
            {/* Bids */}
            <div className="space-y-0.5">
              {orderBook.bids.slice(0, 8).map((bid, i) => {
                const maxTotal = orderBook.bids[orderBook.bids.length - 1].total;
                const pct = (bid.total / maxTotal) * 100;
                return (
                  <div key={`bid-${i}`} className="relative grid grid-cols-3 text-xs py-0.5 px-2 tabular-nums">
                    <div className="absolute inset-y-0 right-0 bg-emerald-500/8" style={{ width: `${pct}%` }} />
                    <span className="text-emerald-400 relative">{formatPrice(bid.price, decimals)}</span>
                    <span className="text-right text-slate-400 relative">{bid.size.toFixed(4)}</span>
                    <span className="text-right text-slate-500 relative">{bid.total.toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Trade panel + Position */}
        <div className="space-y-4">
          {/* Trade panel */}
          <div className="glass rounded-2xl p-5 animate-fade-in-up">
            {/* Buy/Sell toggle */}
            <div className="flex gap-1 p-1 bg-slate-950/40 rounded-xl mb-4">
              <button
                onClick={() => setOrderSide('buy')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${orderSide === 'buy' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'text-slate-400 hover:text-slate-200'}`}
              >
                BUY
              </button>
              <button
                onClick={() => setOrderSide('sell')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${orderSide === 'sell' ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20' : 'text-slate-400 hover:text-slate-200'}`}
              >
                SELL
              </button>
            </div>

            {/* Order type */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setOrderType('market')}
                className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-all ${orderType === 'market' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-slate-700/60 text-slate-400'}`}
              >
                Market
              </button>
              <button
                onClick={() => setOrderType('limit')}
                className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-all ${orderType === 'limit' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-slate-700/60 text-slate-400'}`}
              >
                Limit
              </button>
            </div>

            {/* Price display */}
            <div className="flex items-center justify-between mb-4 p-3 rounded-xl bg-slate-950/40">
              <span className="text-xs text-slate-500">Current Price</span>
              <span className="text-sm font-bold text-slate-200 tabular-nums">
                {selectedAsset.category === 'forex' ? '' : '$'}{formatPrice(currentPrice, decimals)}
              </span>
            </div>

            {/* Limit price input */}
            {orderType === 'limit' && (
              <div className="mb-3">
                <label className="block text-xs text-slate-400 mb-1.5">Limit Price</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder={currentPrice.toString()}
                  className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
                />
              </div>
            )}

            {/* Amount input */}
            <div className="mb-3">
              <label className="block text-xs text-slate-400 mb-1.5">
                Amount ({selectedAsset.symbol.split(' ')[0]})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
              />
            </div>

            {/* Quick amount buttons */}
            <div className="grid grid-cols-4 gap-1.5 mb-4">
              {[0.25, 0.5, 0.75, 1].map((pct) => {
                const max = orderSide === 'buy' ? maxBuyQty : maxSellQty;
                return (
                  <button
                    key={pct}
                    onClick={() => setAmount((max * pct).toFixed(6))}
                    className="py-1.5 rounded-lg text-xs font-medium glass text-slate-400 hover:text-slate-200 transition-all"
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                );
              })}
            </div>

            {/* Order summary */}
            {amount && (
              <div className="mb-4 p-3 rounded-xl bg-slate-950/40 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Est. Total</span>
                  <span className="text-slate-300 tabular-nums font-semibold">
                    ${formatPrice(parseFloat(amount) * (orderType === 'limit' && limitPrice ? parseFloat(limitPrice) : currentPrice))}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Available</span>
                  <span className="text-slate-400 tabular-nums">
                    {orderSide === 'buy'
                      ? `$${formatPrice(PAPER_BALANCE)}`
                      : `${formatPrice(maxSellQty, 6)} ${selectedAsset.symbol.split(' ')[0]}`}
                  </span>
                </div>
              </div>
            )}

            {/* Submit button */}
            <button
              onClick={placeOrder}
              disabled={orderBusy || !amount}
              className={`w-full py-3.5 font-bold rounded-xl text-sm transition-all duration-300 disabled:opacity-40 flex items-center justify-center gap-2 ${
                orderSide === 'buy'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40'
                  : 'bg-rose-500 hover:bg-rose-400 text-white shadow-lg shadow-rose-500/25 hover:shadow-rose-500/40'
              }`}
            >
              {orderBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : orderSide === 'buy' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
              {orderSide === 'buy' ? 'Buy' : 'Sell'} {selectedAsset.symbol.split(' ')[0]}
            </button>

            {orderMsg && (
              <div className={`mt-3 text-xs px-3 py-2.5 rounded-xl animate-fade-in-up ${orderMsg.startsWith('Error') || orderMsg.startsWith('Insufficient') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
                {orderMsg}
              </div>
            )}
          </div>

          {/* Current position card */}
          <div className="glass rounded-2xl p-5 animate-fade-in-up" style={{ animationDelay: '80ms' }}>
            <div className="flex items-center gap-2 mb-3">
              <Wallet className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-slate-200">Your Position</h3>
            </div>
            {currentPosition ? (
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Quantity</span>
                  <span className="text-slate-300 tabular-nums">{formatPrice(currentPosition.quantity, 6)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Avg. Entry</span>
                  <span className="text-slate-300 tabular-nums">${formatPrice(currentPosition.avg_buy_price, decimals)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Market Value</span>
                  <span className="text-slate-300 tabular-nums">${formatPrice(positionValue)}</span>
                </div>
                <div className="flex justify-between text-xs pt-2 border-t border-slate-800/60">
                  <span className="text-slate-500">Unrealized P&L</span>
                  <span className={`tabular-nums font-semibold flex items-center gap-1 ${positionPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {positionPnl >= 0 ? '+' : ''}${formatPrice(Math.abs(positionPnl))}
                    <span className="text-slate-600">({formatChange(positionPnlPct)})</span>
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 text-center py-3">No open position in {selectedAsset.symbol}. Place a buy order to open one.</p>
            )}
          </div>

          {/* Paper balance */}
          <div className="glass rounded-2xl p-5 animate-fade-in-up" style={{ animationDelay: '160ms' }}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider">Paper Balance</div>
                <div className="text-2xl font-bold text-slate-100 tabular-nums mt-1">${formatPrice(PAPER_BALANCE)}</div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/15 to-blue-500/10 border border-emerald-500/20 flex items-center justify-center">
                <Wallet className="w-5 h-5 text-emerald-400" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trade history */}
      <div className="glass rounded-2xl p-5 animate-fade-in-up" style={{ animationDelay: '120ms' }}>
        <div className="flex items-center gap-2 mb-4">
          <Clock className="w-4 h-4 text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-200">Recent Orders</h3>
          {trades.length > 0 && <span className="text-xs text-slate-600">({trades.length})</span>}
        </div>
        {trades.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">No orders yet. Place your first trade above.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-600 border-b border-slate-800/60">
                  <th className="text-left py-2 px-3 font-medium">Time</th>
                  <th className="text-left py-2 px-3 font-medium">Pair</th>
                  <th className="text-left py-2 px-3 font-medium">Side</th>
                  <th className="text-left py-2 px-3 font-medium">Type</th>
                  <th className="text-right py-2 px-3 font-medium">Qty</th>
                  <th className="text-right py-2 px-3 font-medium">Price</th>
                  <th className="text-right py-2 px-3 font-medium">Total</th>
                  <th className="text-right py-2 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => (
                  <tr key={t.id} className="border-b border-slate-800/40 hover:bg-slate-800/20 transition-colors">
                    <td className="py-2.5 px-3 text-slate-500">{timeAgo(t.created_at)}</td>
                    <td className="py-2.5 px-3 text-slate-300 font-medium">{t.asset_symbol}</td>
                    <td className="py-2.5 px-3">
                      <span className={`font-bold ${t.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {t.side.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 capitalize">{t.order_type}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">{formatPrice(t.quantity, 6)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">${formatPrice(t.price, decimals)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">${formatPrice(t.total_value)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full ${t.status === 'filled' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Go Live CTA */}
      <div className="relative overflow-hidden rounded-3xl glass p-6 animate-fade-in-up">
        <div className="absolute -right-10 -top-10 w-44 h-44 bg-emerald-500/15 rounded-full blur-3xl animate-glow-pulse" />
        <div className="relative flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-blue-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">Ready to trade with real capital?</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-md leading-relaxed">
                You've practiced here with virtual funds. When you're ready, trade live through our regulated partner brokers and earn cash-back on every trade.
              </p>
            </div>
          </div>
          <button
            onClick={onNavigateHub}
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold text-sm transition-all duration-300 shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:-translate-y-0.5 shrink-0"
          >
            Explore Partner Brokers
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-3 mt-4 pt-4 border-t border-slate-800/60">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Shield className="w-3.5 h-3.5 text-emerald-400/60" />
            Regulated brokers
          </div>
          <div className="w-px h-3 bg-slate-700" />
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Wallet className="w-3.5 h-3.5 text-emerald-400/60" />
            Cash-back on every trade
          </div>
          <div className="w-px h-3 bg-slate-700" />
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400/60" />
            KYC verified
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="flex items-center gap-1.5 text-xs text-amber-400/70 justify-center">
        <AlertCircle className="w-3.5 h-3.5" />
        Paper trading terminal — simulated orders with virtual funds. Not real trading or financial advice.
      </div>
    </div>
  );
}
