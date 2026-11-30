import { useEffect, useState } from 'react';

export type PairQuote = { usd: number | null; change_24h: number };
export type ForexQuote = { rate: number | null; change_24h: number };
export type MarketData = {
  crypto: Record<string, PairQuote>;
  forex: Record<string, ForexQuote>;
  updated: string | null;
  timestamp: string;
  source?: 'live' | 'unavailable';
};

const EMPTY_MARKET_DATA: MarketData = {
  crypto: {},
  forex: {},
  updated: null,
  timestamp: '',
  source: 'unavailable',
};

export function useMarketData() {
  const [data, setData] = useState<MarketData>(EMPTY_MARKET_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/market-data`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
          },
        });
        const json = await res.json();
        if (!res.ok || json.source !== 'live') throw new Error(json.error || `Market data request failed (${res.status})`);
        if (!active) return;
        setData(json as MarketData);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Live market feed unavailable');
      } finally {
        if (active) setLoading(false);
      }
    };
    poll();
    const interval = window.setInterval(poll, 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  return { data, loading, error, usingFallback: false };
}
