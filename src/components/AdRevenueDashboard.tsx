import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, type AdRevenuePool, type AdImpression, type AdRevenueWithdrawal, type Profile } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { formatPrice, timeAgo } from '@/lib/format';
import {
  ArrowLeft, DollarSign, Eye, TrendingUp, Wallet, Loader2,
  ArrowUpRight, PiggyBank, Percent, Clock, CheckCircle2, X,
  Sparkles, Zap, Coins,
} from 'lucide-react';

const USER_SHARE_PCT = 50;
const APP_SHARE_PCT = 50;
const CPM_CENTS = 400; // $4.00 per 1000 impressions
const AD_INTERVAL_MS = 45_000;

type AdBanner = {
  title: string;
  subtitle: string;
  cta: string;
  color: string;
};

const AD_BANNERS: AdBanner[] = [
  { title: 'Trade Smarter with Axi Select', subtitle: 'Low spreads. Fast execution. Regulated broker.', cta: 'Learn More', color: 'from-emerald-500/15 to-blue-500/10 border-emerald-500/20' },
  { title: 'Fund Your Trading Edge', subtitle: 'Prop firm challenges with FundingPips.', cta: 'Get Funded', color: 'from-amber-500/15 to-orange-500/10 border-amber-500/20' },
  { title: 'Unlock Premium Signals', subtitle: 'Upgrade for AI-powered trade signals.', cta: 'Go Premium', color: 'from-blue-500/15 to-cyan-500/10 border-blue-500/20' },
  { title: 'Earn While You Trade', subtitle: '5% cash-back on every trade via partner brokers.', cta: 'Activate', color: 'from-fuchsia-500/15 to-purple-500/10 border-fuchsia-500/20' },
];

export function AdRevenueDashboard({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const [pool, setPool] = useState<AdRevenuePool | null>(null);
  const [impressions, setImpressions] = useState<AdImpression[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdRevenueWithdrawal[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [adIndex, setAdIndex] = useState(0);
  const [adVisible, setAdVisible] = useState(true);
  const [crediting, setCrediting] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);
  const creditedRef = useRef<Set<string>>(new Set());

  const loadAll = useCallback(async () => {
    if (!user) return;
    const [{ data: p }, { data: imp }, { data: w }, { data: prof }] = await Promise.all([
      supabase.from('ad_revenue_pool').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('ad_impressions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('ad_revenue_withdrawals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(10),
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    ]);
    setPool(p as AdRevenuePool | null);
    setImpressions((imp as AdImpression[]) ?? []);
    setWithdrawals((w as AdRevenueWithdrawal[]) ?? []);
    setProfile(prof as Profile | null);
    setLoading(false);
  }, [user]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Simulated ad rotation + credit
  useEffect(() => {
    if (!user || !adVisible) return;
    const adKey = `ad-${adIndex}-${Date.now()}`;
    if (creditedRef.current.has(adKey)) return;

    const creditTimer = setTimeout(() => {
      creditImpression(adIndex);
    }, 3000);

    const rotateTimer = setTimeout(() => {
      setAdIndex((i) => (i + 1) % AD_BANNERS.length);
    }, AD_INTERVAL_MS);

    return () => {
      clearTimeout(creditTimer);
      clearTimeout(rotateTimer);
    };
  }, [user, adIndex, adVisible]);

  async function creditImpression(unitIndex: number) {
    if (!user || crediting) return;
    setCrediting(true);
    const revenueCents = Math.round(CPM_CENTS / 1000 + Math.random() * 2);
    const userShareCents = Math.round(revenueCents * USER_SHARE_PCT / 100);
    const appShareCents = revenueCents - userShareCents;

    const { error: impError } = await supabase.from('ad_impressions').insert({
      user_id: user.id,
      ad_unit: `banner_${unitIndex}`,
      revenue_cents: revenueCents,
      user_share_cents: userShareCents,
      app_share_cents: appShareCents,
    });
    if (impError) { setCrediting(false); return; }

    // Upsert pool
    if (pool) {
      const newEarnings = Number(pool.total_earnings) + userShareCents / 100;
      const newBalance = Number(pool.available_balance) + userShareCents / 100;
      const newImps = pool.total_impressions + 1;
      await supabase.from('ad_revenue_pool').update({
        total_impressions: newImps,
        total_earnings: newEarnings,
        available_balance: newBalance,
        last_impression_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq('id', pool.id);
    } else {
      await supabase.from('ad_revenue_pool').insert({
        user_id: user.id,
        total_impressions: 1,
        total_earnings: userShareCents / 100,
        available_balance: userShareCents / 100,
        last_impression_at: new Date().toISOString(),
      });
    }
    loadAll();
    setCrediting(false);
  }

  async function requestWithdraw() {
    if (!user || !withdrawAmount) return;
    const amt = parseFloat(withdrawAmount);
    if (amt <= 0) { setWithdrawMsg('Enter a valid amount.'); return; }
    if (pool && amt > Number(pool.available_balance)) {
      setWithdrawMsg('Amount exceeds available balance.');
      return;
    }
    setWithdrawBusy(true);
    setWithdrawMsg(null);
    const payoutMethod = profile?.preferred_payout_method ?? 'paypal';
    const { error } = await supabase.from('ad_revenue_withdrawals').insert({
      user_id: user.id,
      amount: amt,
      payout_method: payoutMethod,
      status: 'pending',
    });
    if (error) {
      setWithdrawMsg(`Error: ${error.message}`);
    } else {
      // Deduct from available balance
      if (pool) {
        await supabase.from('ad_revenue_pool').update({
          available_balance: Number(pool.available_balance) - amt,
          withdrawn_amount: Number(pool.withdrawn_amount) + amt,
          updated_at: new Date().toISOString(),
        }).eq('id', pool.id);
      }
      setWithdrawMsg(`Withdrawal request for $${formatPrice(amt)} submitted via ${payoutMethod}. You'll be notified when it's processed.`);
      setWithdrawAmount('');
      loadAll();
    }
    setWithdrawBusy(false);
    setTimeout(() => setWithdrawMsg(null), 5000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const availableBalance = Number(pool?.available_balance ?? 0);
  const totalEarnings = Number(pool?.total_earnings ?? 0);
  const withdrawnAmount = Number(pool?.withdrawn_amount ?? 0);
  const totalImps = pool?.total_impressions ?? 0;
  const currentAd = AD_BANNERS[adIndex];

  // Calculate app revenue from impressions
  const appRevenue = impressions.reduce((s, i) => s + i.app_share_cents, 0) / 100;
  const userRevenueFromImps = impressions.reduce((s, i) => s + i.user_share_cents, 0) / 100;

  // Earnings sparkline data
  const earningsByDay: { day: string; amount: number }[] = [];
  const now = new Date();
  for (let d = 6; d >= 0; d--) {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const dayImps = impressions.filter((i) => {
      const t = new Date(i.created_at);
      return t >= dayStart && t < dayEnd;
    });
    const dayAmount = dayImps.reduce((s, i) => s + i.user_share_cents, 0) / 100;
    earningsByDay.push({ day: dayStart.toLocaleDateString('en-US', { weekday: 'short' }), amount: dayAmount });
  }
  const maxDayAmount = Math.max(...earningsByDay.map((d) => d.amount), 0.01);

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Ad Revenue Earnings</h1>
      </div>

      {/* Live ad banner */}
      <div className="relative overflow-hidden rounded-2xl glass p-1.5 animate-fade-in-up">
        <div className={`relative rounded-xl bg-gradient-to-r ${currentAd.color} border p-5`}>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-800/60 px-1.5 py-0.5 rounded">Sponsored</span>
                {crediting && (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 animate-fade-in-up">
                    <Zap className="w-3 h-3" /> Earning credit...
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold text-slate-100">{currentAd.title}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{currentAd.subtitle}</p>
            </div>
            <button className="px-4 py-2 rounded-lg bg-slate-800/60 border border-slate-700/60 text-xs font-medium text-slate-200 hover:bg-slate-700/60 transition-all flex items-center gap-1.5 shrink-0">
              {currentAd.cta} <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-700/30">
            <span className="text-[10px] text-slate-500 flex items-center gap-1">
              <Eye className="w-3 h-3" /> You earn {USER_SHARE_PCT}% of ad revenue — keep this banner visible to accumulate earnings.
            </span>
            <button
              onClick={() => setAdVisible((v) => !v)}
              className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
            >
              {adVisible ? 'Pause ads' : 'Resume ads'}
            </button>
          </div>
        </div>
      </div>

      {/* Earnings stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade-in-up" style={{ animationDelay: '60ms' }}>
        <StatCard
          icon={<Wallet className="w-4 h-4 text-emerald-400" />}
          label="Available"
          value={`$${formatPrice(availableBalance)}`}
          highlight
        />
        <StatCard
          icon={<TrendingUp className="w-4 h-4 text-blue-400" />}
          label="Total Earned"
          value={`$${formatPrice(totalEarnings)}`}
        />
        <StatCard
          icon={<Eye className="w-4 h-4 text-slate-400" />}
          label="Ad Views"
          value={totalImps.toString()}
        />
        <StatCard
          icon={<PiggyBank className="w-4 h-4 text-amber-400" />}
          label="Withdrawn"
          value={`$${formatPrice(withdrawnAmount)}`}
        />
      </div>

      {/* Revenue split visualization */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '120ms' }}>
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center">
            <Percent className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Revenue Split</h3>
            <p className="text-xs text-slate-500">How ad revenue is divided</p>
          </div>
        </div>

        {/* Split bar */}
        <div className="mb-5">
          <div className="flex h-6 rounded-full overflow-hidden ring-1 ring-slate-700/30">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 flex items-center justify-center transition-all duration-700"
              style={{ width: `${USER_SHARE_PCT}%` }}
            >
              <span className="text-[10px] font-bold text-white">You {USER_SHARE_PCT}%</span>
            </div>
            <div
              className="bg-gradient-to-r from-slate-600 to-slate-500 flex items-center justify-center transition-all duration-700"
              style={{ width: `${APP_SHARE_PCT}%` }}
            >
              <span className="text-[10px] font-bold text-white">App {APP_SHARE_PCT}%</span>
            </div>
          </div>
        </div>

        {/* Split breakdown */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Coins className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-400">Your Share</span>
            </div>
            <div className="text-2xl font-bold text-slate-100 tabular-nums">${formatPrice(totalEarnings)}</div>
            <div className="text-xs text-slate-500 mt-1">{totalImps} views credited</div>
          </div>
          <div className="rounded-2xl border border-slate-700/40 bg-slate-800/20 p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-400">App Revenue</span>
            </div>
            <div className="text-2xl font-bold text-slate-300 tabular-nums">${formatPrice(appRevenue)}</div>
            <div className="text-xs text-slate-500 mt-1">From your activity</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-4">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400/60" />
          Rate: ${CPM_CENTS / 100} per 1,000 views (CPM). You earn {USER_SHARE_PCT}% of every view.
        </div>
      </div>

      {/* 7-day earnings chart */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '160ms' }}>
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center">
            <TrendingUp className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">7-Day Earnings</h3>
            <p className="text-xs text-slate-500">Your daily ad revenue share</p>
          </div>
        </div>
        <div className="flex items-end justify-between gap-2 h-32">
          {earningsByDay.map((d, i) => {
            const h = Math.max(4, (d.amount / maxDayAmount) * 100);
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full flex items-end justify-center h-full">
                  <div
                    className="w-full max-w-[40px] rounded-t-lg bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-700 relative group"
                    style={{ height: `${h}%` }}
                  >
                    <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-400 tabular-nums opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      ${formatPrice(d.amount, 4)}
                    </div>
                  </div>
                </div>
                <span className="text-[10px] text-slate-500">{d.day}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Withdrawal section */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '200ms' }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/20 flex items-center justify-center">
              <Wallet className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-200">Withdraw Earnings</h3>
              <p className="text-xs text-slate-500">Send to your {profile?.preferred_payout_method === 'crypto' ? 'crypto wallet' : 'PayPal'}</p>
            </div>
          </div>
          <button
            onClick={() => setShowWithdraw(true)}
            disabled={availableBalance < 1}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold text-sm transition-all duration-300 shadow-lg shadow-emerald-500/25 hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 flex items-center gap-2"
          >
            <ArrowUpRight className="w-4 h-4" /> Withdraw
          </button>
        </div>
        {availableBalance < 1 && (
          <p className="text-xs text-slate-500 mt-3">Minimum balance of $1.00 required to withdraw. Keep the ad banner visible to earn more.</p>
        )}

        {/* Withdrawal history */}
        {withdrawals.length > 0 && (
          <div className="mt-5 space-y-2">
            <h4 className="text-xs font-semibold text-slate-400 px-1">Withdrawal History</h4>
            {withdrawals.map((w) => (
              <div key={w.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3 h-3" />
                  {timeAgo(w.created_at)}
                </span>
                <span className="text-slate-300 font-medium tabular-nums">${formatPrice(Number(w.amount))}</span>
                <span className="text-slate-500 capitalize">{w.payout_method}</span>
                <span className={`flex items-center gap-1 ${w.status === 'completed' ? 'text-emerald-400' : w.status === 'pending' ? 'text-amber-400' : 'text-rose-400'}`}>
                  {w.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                  {w.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent impressions feed */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '240ms' }}>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-slate-700/30 border border-slate-600/30 flex items-center justify-center">
            <Eye className="w-4 h-4 text-slate-400" />
          </div>
          <h3 className="text-sm font-semibold text-slate-200">Recent Ad Credits</h3>
        </div>
        {impressions.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">No ad views yet — keep the banner visible above to start earning.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {impressions.map((imp) => (
              <div key={imp.id} className="flex items-center gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800/60">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/15 flex items-center justify-center shrink-0">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-300">Ad view credited</div>
                  <div className="text-[10px] text-slate-500">{timeAgo(imp.created_at)} • {imp.ad_unit}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-emerald-400 font-semibold tabular-nums">+${formatPrice(imp.user_share_cents / 100, 4)}</div>
                  <div className="text-[10px] text-slate-600 tabular-nums">of ${formatPrice(imp.revenue_cents / 100, 4)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Withdraw modal */}
      {showWithdraw && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in-up" onClick={() => setShowWithdraw(false)}>
          <div className="glass rounded-3xl p-7 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-slate-100">Withdraw Ad Earnings</h3>
              <button onClick={() => setShowWithdraw(false)} className="text-slate-500 hover:text-slate-200 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Available balance: <span className="text-emerald-400 font-semibold">${formatPrice(availableBalance)}</span>
              <br />Funds will be sent to your {profile?.preferred_payout_method === 'crypto' ? 'crypto wallet' : 'PayPal'} ({profile?.preferred_payout_method === 'crypto' ? profile?.crypto_wallet_address : profile?.paypal_email || 'not configured'}).
            </p>
            {profile?.preferred_payout_method === 'crypto' && (
              <div className='flex items-center gap-2 px-3 py-2.5 rounded-xl bg-amber-500/5 border border-amber-500/15 text-xs text-amber-300/80 mb-4'>
                <Clock className='w-3.5 h-3.5 shrink-0' />
                Crypto withdrawals are sent as USDT on Binance Smart Chain. Funds typically arrive in 1-5 minutes after processing.
              </div>
            )}
            {profile?.preferred_payout_method === 'paypal' && (
              <div className='flex items-center gap-2 px-3 py-2.5 rounded-xl bg-sky-500/5 border border-sky-500/15 text-xs text-sky-300/80 mb-4'>
                <Clock className='w-3.5 h-3.5 shrink-0' />
                PayPal withdrawals typically arrive within 1-2 business days after processing.
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Amount (USD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={availableBalance}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
              />
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => setWithdrawAmount(availableBalance.toFixed(2))} className="flex-1 py-2 rounded-lg text-xs font-medium glass text-slate-400 hover:text-slate-200 transition-all">Max</button>
              <button onClick={() => setWithdrawAmount('5')} className="flex-1 py-2 rounded-lg text-xs font-medium glass text-slate-400 hover:text-slate-200 transition-all">$5</button>
              <button onClick={() => setWithdrawAmount('10')} className="flex-1 py-2 rounded-lg text-xs font-medium glass text-slate-400 hover:text-slate-200 transition-all">$10</button>
            </div>
            <button
              onClick={requestWithdraw}
              disabled={withdrawBusy || !withdrawAmount}
              className="mt-5 w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 transition-all duration-300"
            >
              {withdrawBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpRight className="w-4 h-4" />}
              Submit Withdrawal
            </button>
            {withdrawMsg && (
              <div className={`mt-3 text-xs px-4 py-3 rounded-xl animate-fade-in-up ${withdrawMsg.startsWith('Error') || withdrawMsg.startsWith('Amount') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
                {withdrawMsg}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-xs text-slate-500 justify-center">
        <Sparkles className="w-3.5 h-3.5" />
        Ad revenue is simulated for demonstration. Real ad integration requires an ad network partner.
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${highlight ? 'glass border-emerald-500/20' : 'glass'}`}>
      <div className="flex items-center gap-1.5 mb-2">{icon}<span className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</span></div>
      <div className={`text-lg font-bold tabular-nums ${highlight ? 'text-emerald-400' : 'text-slate-200'}`}>{value}</div>
    </div>
  );
}
