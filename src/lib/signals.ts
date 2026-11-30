import type { MarketData } from '@/hooks/useMarketData';

export type Signal = {
  id: string;
  symbol: string;
  name: string;
  category: 'crypto' | 'forex';
  side: 'BUY' | 'SELL';
  entry: number | null;
  confidence: number;
  note: string;
  createdAt: number;
  takeProfit1: number | null;
  takeProfit2: number | null;
  takeProfit3: number | null;
  stopLoss: number | null;
  riskRewardRatio: number | null;
  status: 'active' | 'tp1_hit' | 'tp2_hit' | 'tp3_hit' | 'sl_hit' | 'closed';
};

const meta: Record<string, { symbol: string; name: string }> = {
  btc: { symbol: 'BTC / USDT', name: 'Bitcoin' }, eth: { symbol: 'ETH / USDT', name: 'Ethereum' },
  sol: { symbol: 'SOL / USDT', name: 'Solana' }, xrp: { symbol: 'XRP / USDT', name: 'XRP' },
  doge: { symbol: 'DOGE / USDT', name: 'Dogecoin' }, ada: { symbol: 'ADA / USDT', name: 'Cardano' },
  avax: { symbol: 'AVAX / USDT', name: 'Avalanche' }, link: { symbol: 'LINK / USDT', name: 'Chainlink' },
  dot: { symbol: 'DOT / USDT', name: 'Polkadot' }, matic: { symbol: 'MATIC / USDT', name: 'Polygon' },
  ltc: { symbol: 'LTC / USDT', name: 'Litecoin' }, bnb: { symbol: 'BNB / USDT', name: 'BNB' },
};

export function generateSignals(data: MarketData, count = 4): Signal[] {
  const candidates = Object.entries(data.crypto)
    .filter(([key, quote]) => meta[key] && typeof quote.usd === 'number')
    .map(([key, quote]) => ({ key, price: quote.usd as number, change: quote.change_24h }));
  return candidates
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, count)
    .map(({ key, price, change }, index) => {
      const buy = change >= 0;
      const volatility = Math.max(Math.abs(change) / 100, 0.01);
      const stopLoss = price * (buy ? 1 - volatility * 1.2 : 1 + volatility * 1.2);
      const takeProfit1 = price * (buy ? 1 + volatility * 1.5 : 1 - volatility * 1.5);
      const takeProfit2 = price * (buy ? 1 + volatility * 3 : 1 - volatility * 3);
      const takeProfit3 = price * (buy ? 1 + volatility * 5 : 1 - volatility * 5);
      const risk = Math.abs(price - stopLoss);
      const reward = Math.abs(takeProfit2 - price);
      return {
        id: `live-${key}-${data.timestamp}-${index}`, symbol: meta[key].symbol, name: meta[key].name,
        category: 'crypto', side: buy ? 'BUY' : 'SELL', entry: price,
        confidence: Math.min(98, Math.round(55 + Math.abs(change) * 4)),
        note: `${buy ? 'Positive' : 'Negative'} 24-hour momentum from the live market feed.`,
        createdAt: Date.now(), takeProfit1, takeProfit2, takeProfit3, stopLoss,
        riskRewardRatio: risk ? reward / risk : null, status: 'active',
      };
    });
}
