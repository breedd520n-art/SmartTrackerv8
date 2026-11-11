import { useEffect, useState } from 'react';

export type PairQuote = { usd: number | null; change_24h: number };
export type ForexQuote = { rate: number | null; change_24h: number };

export type MarketData = {
  crypto: Record<string, PairQuote>;
  forex: Record<string, ForexQuote>;
  updated: string | null;
  timestamp: string;
};

const FALLBACK: MarketData = {
  crypto: {
    btc: { usd: 92450.2, change_24h: 3.4 },
    eth: { usd: 3420.5, change_24h: 2.1 },
    sol: { usd: 178.3, change_24h: 5.2 },
    xrp: { usd: 2.31, change_24h: 1.8 },
    doge: { usd: 0.389, change_24h: -1.2 },
    ada: { usd: 1.05, change_24h: 0.7 },
    avax: { usd: 41.2, change_24h: 3.1 },
    link: { usd: 23.4, change_24h: -0.5 },
    dot: { usd: 9.8, change_24h: 1.4 },
    matic: { usd: 0.52, change_24h: -2.1 },
    ltc: { usd: 108.5, change_24h: 0.9 },
    bnb: { usd: 715.0, change_24h: 2.6 },
  },
  forex: {
    eur_usd: { rate: 1.0842, change_24h: -0.1 },
    gbp_usd: { rate: 1.2715, change_24h: 0.05 },
    jpy_usd: { rate: 0.0067, change_24h: 0.02 },
    aud_usd: { rate: 0.662, change_24h: -0.15 },
    cad_usd: { rate: 0.715, change_24h: 0.08 },
    chf_usd: { rate: 1.145, change_24h: -0.03 },
    nzd_usd: { rate: 0.605, change_24h: 0.12 },
  },
  updated: null,
  timestamp: new Date().toISOString(),
};

export function useMarketData() {
  const [data, setData] = useState<MarketData>(FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/market-data`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
          },
        });
        if (!res.ok) throw new Error(`Market data request failed (${res.status})`);
        const json = (await res.json()) as (MarketData & { error?: string });
        if (json.error) throw new Error(json.error);
        if (!active) return;
        // Merge with fallback so any missing pair still renders
        setData({
          crypto: { ...FALLBACK.crypto, ...json.crypto },
          forex: { ...FALLBACK.forex, ...json.forex },
          updated: json.updated ?? null,
          timestamp: json.timestamp,
        });
        setError(null);
        setUsingFallback(false);
      } catch (e) {
        if (!active) return;
        setError((e as Error).message);
        setData(FALLBACK);
        setUsingFallback(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    poll();
    const interval = setInterval(poll, 60_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return { data, loading, error, usingFallback };
}
