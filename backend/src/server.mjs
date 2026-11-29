import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';

const log = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
const port = Number(process.env.PORT || 8080);
const timeoutMs = Number(process.env.BRAIINS_TIMEOUT_MS || 10000);
const baseUrl = (process.env.BRAIINS_POOL_API_BASE_URL || 'https://pool.braiins.com').replace(/\\/$/, '');
const token = process.env.BRAIINS_POOL_API_KEY;
const authHeader = process.env.BRAIINS_AUTH_HEADER || 'Authorization';
const authPrefix = process.env.BRAIINS_AUTH_PREFIX ?? 'Bearer ';
const paths = {
  profile: process.env.BRAIINS_PROFILE_PATH || '/accounts/profile/json/',
  stats: process.env.BRAIINS_STATS_PATH || '/stats/json/',
  workers: process.env.BRAIINS_WORKERS_PATH || '/accounts/workers/json/'
};

if (!token) log.warn('BRAIINS_POOL_API_KEY is not configured; Braiins routes will return 503');

app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '64kb' }));
app.use(cors({
  origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(v => v.trim()),
  methods: ['GET'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

const hit = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const item = hit.get(key) || { start: now, count: 0 };
  if (now - item.start > 60_000) { item.start = now; item.count = 0; }
  item.count += 1; hit.set(key, item);
  if (item.count > Number(process.env.RATE_LIMIT_PER_MINUTE || 60)) return res.status(429).json({ error: 'rate_limit_exceeded' });
  next();
}
app.use(rateLimit);

function upstreamUrl(path) {
  return new URL(path, `${baseUrl}/`).toString();
}

async function braiinsGet(path) {
  if (!token) {
    const err = new Error('Braiins API key is not configured');
    err.status = 503;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(upstreamUrl(path), {
      method: 'GET',
      headers: { Accept: 'application/json', [authHeader]: `${authPrefix}${token}` },
      signal: controller.signal
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text.slice(0, 2000) }; }
    if (!response.ok) {
      const err = new Error(`Braiins upstream returned HTTP ${response.status}`);
      err.status = response.status >= 500 ? 502 : response.status;
      err.upstreamStatus = response.status;
      throw err;
    }
    return data;
  } finally { clearTimeout(timer); }
}

async function routeGet(path, res) {
  try { return res.json(await braiinsGet(path)); }
  catch (err) {
    if (err.name === 'AbortError') return res.status(504).json({ error: 'braiins_timeout' });
    log.error({ err: err.message, status: err.status }, 'Braiins request failed');
    return res.status(err.status || 502).json({ error: err.status === 503 ? 'braiins_not_configured' : 'braiins_request_failed' });
  }
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'smarttrackerv8-braiins-api', configured: Boolean(token) }));
app.get('/api/braiins/profile', (_req, res) => routeGet(paths.profile, res));
app.get('/api/braiins/stats', (_req, res) => routeGet(paths.stats, res));
app.get('/api/braiins/workers', (_req, res) => routeGet(paths.workers, res));
app.get('/api/braiins/summary', async (_req, res) => {
  try {
    const [profile, stats, workers] = await Promise.all([
      braiinsGet(paths.profile), braiinsGet(paths.stats), braiinsGet(paths.workers)
    ]);
    res.json({ profile, stats, workers });
  } catch (err) {
    if (err.name === 'AbortError') return res.status(504).json({ error: 'braiins_timeout' });
    log.error({ err: err.message, status: err.status }, 'Braiins summary failed');
    res.status(err.status || 502).json({ error: err.status === 503 ? 'braiins_not_configured' : 'braiins_request_failed' });
  }
});

app.use((_req, res) => res.status(404).json({ error: 'not_found' }));
app.listen(port, '0.0.0.0', () => log.info({ port }, 'Smart TrackerV8 Braiins API listening'));
