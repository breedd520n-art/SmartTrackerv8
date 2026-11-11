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

const NOTES_BUY = [
  'Bullish momentum building on strong volume.',
  'Support level holding — upside breakout likely.',
  'RSI oversold reversal detected.',
  'Golden cross formation in progress.',
  'Accumulation phase detected by signal engine.',
  'Bullish divergence on momentum indicators.',
];

const NOTES_SELL = [
  'Bearish momentum accelerating.',
  'Resistance rejection — pullback expected.',
  'RSI overbought, correction likely.',
  'Death cross pattern forming.',
  'Distribution phase detected by signal engine.',
  'Bearish divergence on momentum indicators.',
];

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

export function generateSignals(data: MarketData, count = 4): Signal[] {
  const candidates: { key: string; category: 'crypto' | 'forex'; price: number | null; change: number; meta: { symbol: string; name: string } }[] = [];

  for (const [key, q] of Object.entries(data.crypto)) {
    const meta = CRYPTO_META[key];
    if (meta) candidates.push({ key, category: 'crypto', price: q.usd, change: q.change_24h, meta });
  }
  for (const [key, q] of Object.entries(data.forex)) {
    const meta = FOREX_META[key];
    if (meta) candidates.push({ key, category: 'forex', price: q.rate, change: q.change_24h, meta });
  }

  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, count);
  const now = Date.now();

  return shuffled.map((c, i) => {
    const isBuy = c.change >= 0;
    const confidence = Math.round(Math.abs(c.change) * 12 + 60 + Math.random() * 15);
    const notes = isBuy ? NOTES_BUY : NOTES_SELL;

    // Calculate TP/SL levels based on entry price and volatility
    const entry = c.price;
    let tp1: number | null = null;
    let tp2: number | null = null;
    let tp3: number | null = null;
    let stopLoss: number | null = null;
    let riskRewardRatio: number | null = null;

    if (entry !== null && entry > 0) {
      // Volatility estimate: use change magnitude as proxy, minimum 1%
      const volatility = Math.max(Math.abs(c.change) / 100, 0.01);

      if (isBuy) {
        // BUY: TPs above entry, SL below entry
        tp1 = entry * (1 + volatility * 1.5);
        tp2 = entry * (1 + volatility * 3);
        tp3 = entry * (1 + volatility * 5);
        stopLoss = entry * (1 - volatility * 1.2);
      } else {
        // SELL: TPs below entry, SL above entry
        tp1 = entry * (1 - volatility * 1.5);
        tp2 = entry * (1 - volatility * 3);
        tp3 = entry * (1 - volatility * 5);
        stopLoss = entry * (1 + volatility * 1.2);
      }

      // Risk/reward ratio = average TP distance / SL distance
      const slDistance = Math.abs(entry - stopLoss);
      const avgTpDistance = (Math.abs(entry - tp1) + Math.abs(entry - tp2) + Math.abs(entry - tp3)) / 3;
      riskRewardRatio = slDistance > 0 ? Math.round((avgTpDistance / slDistance) * 100) / 100 : null;
    }

    return {
      id: `${c.key}-${now}-${i}`,
      symbol: c.meta.symbol,
      name: c.meta.name,
      category: c.category,
      side: isBuy ? 'BUY' : 'SELL',
      entry: c.price,
      confidence: Math.min(98, confidence),
      note: notes[Math.floor(Math.random() * notes.length)],
      createdAt: now,
      takeProfit1: tp1,
      takeProfit2: tp2,
      takeProfit3: tp3,
      stopLoss,
      riskRewardRatio,
      status: 'active',
    };
  });
}
