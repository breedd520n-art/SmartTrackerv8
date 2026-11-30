const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const cryptoIds: Record<string, string> = {
  btc: 'bitcoin', eth: 'ethereum', sol: 'solana', xrp: 'ripple', doge: 'dogecoin',
  ada: 'cardano', avax: 'avalanche-2', link: 'chainlink', dot: 'polkadot',
  matic: 'matic-network', ltc: 'litecoin', bnb: 'binancecoin',
};
const forexPairs = ['eur_usd', 'gbp_usd', 'jpy_usd', 'aud_usd', 'cad_usd', 'chf_usd', 'nzd_usd'];
const forexSymbols = ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const cryptoUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(cryptoIds).join(',')}&vs_currencies=usd&include_24hr_change=true`;
    const forexUrl = `https://api.frankfurter.app/latest?from=USD&to=${forexSymbols.join(',')}`;
    const [cryptoRes, forexRes] = await Promise.all([fetch(cryptoUrl), fetch(forexUrl)]);
    if (!cryptoRes.ok) throw new Error(`Crypto feed returned ${cryptoRes.status}`);
    if (!forexRes.ok) throw new Error(`Forex feed returned ${forexRes.status}`);
    const cryptoRaw = await cryptoRes.json();
    const forexRaw = await forexRes.json();
    const crypto: Record<string, { usd: number; change_24h: number }> = {};
    const forex: Record<string, { rate: number; change_24h: number }> = {};

    for (const [symbol, id] of Object.entries(cryptoIds)) {
      const quote = cryptoRaw[id];
      if (!quote || typeof quote.usd !== 'number') throw new Error(`Missing live quote for ${symbol}`);
      crypto[symbol] = { usd: quote.usd, change_24h: Number(quote.usd_24h_change || 0) };
    }
    for (let i = 0; i < forexPairs.length; i++) {
      const quote = forexRaw.rates?.[forexSymbols[i]];
      if (typeof quote !== 'number' || quote <= 0) throw new Error(`Missing live quote for ${forexPairs[i]}`);
      forex[forexPairs[i]] = { rate: 1 / quote, change_24h: 0 };
    }

    return reply({ crypto, forex, updated: new Date().toISOString(), timestamp: Date.now(), source: 'live' });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : 'Live market feed unavailable', timestamp: Date.now(), source: 'unavailable' }, 503);
  }
});
