import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const CRYPTO_IDS = 'bitcoin,ethereum,solana,ripple,dogecoin,cardano,avalanche-2,chainlink,polkadot,matic-network,litecoin,binancecoin';
const CRYPTO_KEY_MAP: Record<string, string> = {
  bitcoin: 'btc', ethereum: 'eth', solana: 'sol', ripple: 'xrp',
  dogecoin: 'doge', cardano: 'ada', 'avalanche-2': 'avax', chainlink: 'link',
  polkadot: 'dot', 'matic-network': 'matic', litecoin: 'ltc', binancecoin: 'bnb',
};

const FOREX_BASES = ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const cryptoRes = await fetch(
      `https://api.coingecko.com/v3/simple/price?ids=${CRYPTO_IDS}&vs_currencies=usd&include_24hr_change=true`,
      { headers: { Accept: 'application/json' } }
    );
    const cryptoRaw = cryptoRes.ok ? await cryptoRes.json() : {};

    const crypto: Record<string, { usd: number | null; change_24h: number }> = {};
    for (const [cgId, short] of Object.entries(CRYPTO_KEY_MAP)) {
      crypto[short] = {
        usd: cryptoRaw?.[cgId]?.usd ?? null,
        change_24h: cryptoRaw?.[cgId]?.usd_24h_change ?? 0,
      };
    }

    // Forex: fetch all USD-based rates in a single call
    const usdRes = await fetch('https://open.er-api.com/v6/latest/USD');
    const usdData = usdRes.ok ? await usdRes.json() : {};
    const rates: Record<string, number | null> = usdData?.rates ?? {};
    const lastUpdated = usdData?.time_last_update_unix
      ? new Date(usdData.time_last_update_unix * 1000).toISOString()
      : null;

    // Build USD-quoted pairs: BASE/USD = 1/rate(BASE) if rate is USD->BASE
    const forex: Record<string, { rate: number | null; change_24h: number }> = {};
    for (const base of FOREX_BASES) {
      const usdToBase = rates[base] ?? null;
      forex[`${base.toLowerCase()}_usd`] = {
        rate: usdToBase ? 1 / usdToBase : null,
        change_24h: 0,
      };
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Compute 24h change for forex by comparing to previous snapshot
    const { data: prevRow } = await supabase
      .from('market_snapshots')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1);
    const prev = prevRow?.[0];

    if (prev) {
      for (const base of FOREX_BASES) {
        const key = `${base.toLowerCase()}_usd`;
        const prevCol = `forex_${key}` as keyof typeof prev;
        const prevVal = prev[prevCol] as number | null | undefined;
        const curVal = forex[key].rate;
        if (curVal && prevVal) {
          forex[key].change_24h = ((curVal - prevVal) / prevVal) * 100;
        }
      }
    }

    // Persist snapshot
    const snap: Record<string, number | null> = {
      bitcoin_usd: crypto.btc?.usd ?? null,
      ethereum_usd: crypto.eth?.usd ?? null,
      solana_usd: crypto.sol?.usd ?? null,
    };
    for (const base of FOREX_BASES) {
      snap[`forex_${base.toLowerCase()}_usd`] = forex[`${base.toLowerCase()}_usd`].rate;
    }
    await supabase.from('market_snapshots').insert(snap);

    return new Response(
      JSON.stringify({ crypto, forex, updated: lastUpdated, timestamp: new Date().toISOString() }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
