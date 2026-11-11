import { useEffect, useState, useCallback } from 'react';
import { supabase, type CreatorWithdrawal } from '@/lib/supabase';
import { formatPrice, timeAgo } from '@/lib/format';
import {
  ArrowLeft, Users, Crown, DollarSign, TrendingUp, Eye, Clock,
  CheckCircle2, X, Loader2, Wallet, ArrowUpRight, Radio, Activity,
  CreditCard, Bitcoin, Mail, ShieldCheck, AlertCircle, UserCheck,
  UserX, Zap, Gift, RefreshCw, AlertTriangle, Copy, Calendar,
} from 'lucide-react';

type Props = {
  onBack: () => void;
};

type Stats = {
  total_users: number;
  active_subscriptions: number;
  trial_users: number;
  canceled_subscriptions: number;
  basic_subscribers: number;
  pro_subscribers: number;
  monthly_subscribers: number;
  annual_subscribers: number;
  total_subscription_revenue: number;
  monthly_revenue: number;
  annual_revenue: number;
  pending_payments: number;
  submitted_payments: number;
  confirmed_payments: number;
  total_ad_revenue_app_share: number;
  total_ad_impressions: number;
  pending_user_withdrawals: number;
  total_user_withdrawals_amount: number;
  pending_affiliate_commissions: number;
  total_affiliate_commissions_paid: number;
  total_partner_bonuses_paid: number;
  new_users_7d: number;
  new_users_30d: number;
};

type AdminUser = {
  user_id: string;
  email: string;
  created_at: string;
  sub_status: string | null;
  trial_end_date: string | null;
  streak_months: number;
  payment_count: number;
  total_paid: number;
  referral_code: string | null;
  referred_by_code: string | null;
  admin_flag: boolean;
};

type AdminPayment = {
  payment_id: string;
  user_id: string;
  email: string;
  reference_code: string;
  payment_method: string;
  amount_usd: number;
  status: string;
  tx_hash: string | null;
  paypal_transaction_id: string | null;
  created_at: string;
  submitted_at: string | null;
  confirmed_at: string | null;
};

type AdminUserWithdrawal = {
  withdrawal_id: string;
  user_id: string;
  email: string;
  amount: number;
  payout_method: string;
  status: string;
  created_at: string;
  processed_at: string | null;
  crypto_wallet_address: string | null;
  paypal_email: string | null;
};

type Tab = 'overview' | 'payments' | 'users' | 'withdrawals' | 'creator';

type PaymentConfig = {
  usdt_bep20_address: string;
  usdc_address: string;
  paypal_email: string;
  subscription_price_usd: number;
  pro_monthly_price_usd: number;
  annual_basic_price_usd: number;
  annual_pro_price_usd: number;
  affiliate_commission_pct: number;
};

export function CreatorAdminDashboard({ onBack }: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [userWithdrawals, setUserWithdrawals] = useState<AdminUserWithdrawal[]>([]);
  const [creatorWithdrawals, setCreatorWithdrawals] = useState<CreatorWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [showCreatorWithdraw, setShowCreatorWithdraw] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'paypal' | 'crypto' | 'usdt_bep20'>('usdt_bep20');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    const [
      { data: s, error: sErr },
      { data: u, error: uErr },
      { data: p, error: pErr },
      { data: uw, error: uwErr },
      { data: cw, error: cwErr },
    ] = await Promise.all([
      supabase.rpc('get_admin_dashboard_stats'),
      supabase.rpc('get_admin_users_list'),
      supabase.rpc('get_admin_payments'),
      supabase.rpc('get_admin_user_withdrawals'),
      supabase.from('app_creator_withdrawals').select('*').order('created_at', { ascending: false }).limit(20),
    ]);

    // Load payment config for withdrawal address display
    const { data: funcData } = await supabase.functions.invoke('verify-payment', {
      body: JSON.stringify({ action: 'get_config' }),
    });
    if (funcData) setPaymentConfig(funcData as PaymentConfig);

    if (sErr || uErr || pErr || uwErr || cwErr) {
      console.error('Admin load error', { sErr, uErr, pErr, uwErr, cwErr });
    }
    if (s) setStats(s as unknown as Stats);
    if (u) setUsers(u as unknown as AdminUser[]);
    if (p) setPayments(p as unknown as AdminPayment[]);
    if (uw) setUserWithdrawals(uw as unknown as AdminUserWithdrawal[]);
    if (cw) setCreatorWithdrawals(cw as CreatorWithdrawal[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  async function confirmPayment(paymentId: string) {
    setActionLoading(paymentId);
    setActionMsg(null);
    const { data, error } = await supabase.rpc('admin_confirm_payment', { p_payment_id: paymentId });
    if (error) {
      setActionMsg({ text: `Error: ${error.message}`, ok: false });
    } else {
      const result = data as { success?: boolean; message?: string; error?: string };
      setActionMsg({ text: result?.message ?? 'Confirmed', ok: result?.success !== false });
      loadAll();
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 4000);
  }

  async function cancelPayment(paymentId: string) {
    setActionLoading(paymentId);
    setActionMsg(null);
    const { data, error } = await supabase.rpc('admin_cancel_payment', { p_payment_id: paymentId });
    if (error) {
      setActionMsg({ text: `Error: ${error.message}`, ok: false });
    } else {
      const result = data as { success?: boolean; message?: string; error?: string };
      setActionMsg({ text: result?.message ?? 'Canceled', ok: result?.success !== false });
      loadAll();
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 4000);
  }

  async function processUserWithdrawal(withdrawalId: string, approve: boolean) {
    setActionLoading(withdrawalId);
    setActionMsg(null);
    const { data, error } = await supabase.rpc('admin_process_user_withdrawal', {
      p_withdrawal_id: withdrawalId,
      p_approve: approve,
    });
    if (error) {
      setActionMsg({ text: `Error: ${error.message}`, ok: false });
    } else {
      const result = data as { success?: boolean; message?: string; error?: string };
      setActionMsg({ text: result?.message ?? (approve ? 'Approved' : 'Rejected'), ok: result?.success !== false });
      loadAll();
    }
    setActionLoading(null);
    setTimeout(() => setActionMsg(null), 4000);
  }

  function copyAddress() {
    if (!paymentConfig?.usdt_bep20_address) return;
    navigator.clipboard.writeText(paymentConfig.usdt_bep20_address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function submitCreatorWithdrawal() {
    const amt = parseFloat(withdrawAmount);
    if (!amt || amt <= 0) { setActionMsg({ text: 'Enter a valid amount.', ok: false }); return; }
    setWithdrawBusy(true);
    setActionMsg(null);
    const { error } = await supabase.from('app_creator_withdrawals').insert({
      amount: amt,
      payout_method: withdrawMethod,
      status: 'pending',
      reference_note: withdrawMethod === 'usdt_bep20'
        ? `Send USDT (BEP-20) to ${paymentConfig?.usdt_bep20_address ?? 'configured address'}`
        : withdrawMethod === 'paypal'
          ? `Send to PayPal ${paymentConfig?.paypal_email ?? 'configured email'}`
          : 'Crypto wallet withdrawal',
    });
    if (error) {
      setActionMsg({ text: `Error: ${error.message}`, ok: false });
    } else {
      const destLabel = withdrawMethod === 'usdt_bep20'
        ? `USDT (BEP-20) to ${paymentConfig?.usdt_bep20_address?.slice(0, 8)}...${paymentConfig?.usdt_bep20_address?.slice(-6)}`
        : withdrawMethod === 'paypal'
          ? `PayPal (${paymentConfig?.paypal_email})`
          : 'crypto wallet';
      setActionMsg({ text: `Withdrawal request for ${formatPrice(amt)} submitted. Funds will be sent to your ${destLabel}.`, ok: true });
      setWithdrawAmount('');
      setShowCreatorWithdraw(false);
      loadAll();
    }
    setWithdrawBusy(false);
    setTimeout(() => setActionMsg(null), 6000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const pendingPayments = payments.filter((p) => p.status === 'pending' || p.status === 'submitted');
  const pendingUserWds = userWithdrawals.filter((w) => w.status === 'pending');
  const totalAppRevenue = (stats?.total_subscription_revenue ?? 0) + (stats?.total_ad_revenue_app_share ?? 0);

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-2">
          <Crown className="w-5 h-5 text-amber-400" />
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Creator Dashboard</h1>
        </div>
        <button
          onClick={loadAll}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl glass text-xs font-medium text-slate-300 hover:text-emerald-400 transition-all duration-200"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {actionMsg && (
        <div className={`text-xs px-4 py-3 rounded-xl animate-fade-in-up flex items-center gap-2 ${
          actionMsg.ok ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
        }`}>
          {actionMsg.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
          {actionMsg.text}
        </div>
      )}

      {/* Tab navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {([
          { key: 'overview', label: 'Overview', icon: <Activity className="w-3.5 h-3.5" /> },
          { key: 'payments', label: `Payments${pendingPayments.length > 0 ? ` (${pendingPayments.length})` : ''}`, icon: <CreditCard className="w-3.5 h-3.5" /> },
          { key: 'users', label: 'Users', icon: <Users className="w-3.5 h-3.5" /> },
          { key: 'withdrawals', label: `Withdrawals${pendingUserWds.length > 0 ? ` (${pendingUserWds.length})` : ''}`, icon: <Wallet className="w-3.5 h-3.5" /> },
          { key: 'creator', label: 'App Revenue', icon: <DollarSign className="w-3.5 h-3.5" /> },
        ] as { key: Tab; label: string; icon: React.ReactNode }[]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all duration-200 ${
              tab === t.key ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30' : 'glass text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && stats && (
        <div className="space-y-5 animate-fade-in-up">
          {/* Revenue hero */}
          <div className="relative overflow-hidden rounded-3xl glass p-7">
            <div className="absolute -right-12 -top-12 w-52 h-52 bg-amber-500/15 rounded-full blur-3xl animate-glow-pulse" />
            <div className="absolute -left-8 -bottom-12 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl animate-glow-pulse" style={{ animationDelay: '2s' }} />
            <div className="relative">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">Total App Revenue</span>
              </div>
              <div className="text-4xl font-bold shimmer-text tabular-nums">${formatPrice(totalAppRevenue)}</div>
              <div className="grid grid-cols-2 gap-3 mt-5">
                <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Subscriptions</span>
                  </div>
                  <div className="text-xl font-bold text-emerald-400 tabular-nums">${formatPrice(stats.total_subscription_revenue)}</div>
                </div>
                <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Ad Revenue (App Share)</span>
                  </div>
                  <div className="text-xl font-bold text-blue-400 tabular-nums">${formatPrice(stats.total_ad_revenue_app_share)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Tier breakdown */}
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Basic Subs</span>
              </div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums">{stats.basic_subscribers}</div>
            </div>
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <Crown className="w-4 h-4 text-amber-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Pro Subs</span>
              </div>
              <div className="text-lg font-bold text-amber-400 tabular-nums">{stats.pro_subscribers}</div>
            </div>
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <CreditCard className="w-4 h-4 text-slate-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Monthly</span>
              </div>
              <div className="text-lg font-bold text-slate-200 tabular-nums">{stats.monthly_subscribers}</div>
            </div>
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Annual</span>
              </div>
              <div className="text-lg font-bold text-blue-400 tabular-nums">{stats.annual_subscribers}</div>
            </div>
          </div>

          {/* Revenue split */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Monthly Revenue</span>
              </div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums">${formatPrice(stats.monthly_revenue)}</div>
            </div>
            <div className="rounded-2xl glass p-4">
              <div className="flex items-center gap-1.5 mb-2">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Annual Revenue</span>
              </div>
              <div className="text-lg font-bold text-blue-400 tabular-nums">${formatPrice(stats.annual_revenue)}</div>
            </div>
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard icon={<Users className="w-4 h-4 text-slate-400" />} label="Total Users" value={stats.total_users.toString()} />
            <StatCard icon={<Crown className="w-4 h-4 text-amber-400" />} label="Active Subs" value={stats.active_subscriptions.toString()} />
            <StatCard icon={<Clock className="w-4 h-4 text-blue-400" />} label="Trial Users" value={stats.trial_users.toString()} />
            <StatCard icon={<UserX className="w-4 h-4 text-rose-400" />} label="Canceled" value={stats.canceled_subscriptions.toString()} />
            <StatCard icon={<TrendingUp className="w-4 h-4 text-emerald-400" />} label="New (7d)" value={stats.new_users_7d.toString()} />
            <StatCard icon={<Activity className="w-4 h-4 text-blue-400" />} label="New (30d)" value={stats.new_users_30d.toString()} />
            <StatCard icon={<CreditCard className="w-4 h-4 text-emerald-400" />} label="Confirmed Payments" value={stats.confirmed_payments.toString()} />
            <StatCard icon={<AlertTriangle className="w-4 h-4 text-amber-400" />} label="Pending Payments" value={stats.pending_payments.toString()} />
          </div>

          {/* Quick action alerts */}
          <div className="space-y-3">
            {pendingPayments.length > 0 && (
              <button
                onClick={() => setTab('payments')}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 text-left hover:bg-amber-500/10 transition-all duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center">
                    <CreditCard className="w-4 h-4 text-amber-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{pendingPayments.length} payment{pendingPayments.length !== 1 ? 's' : ''} awaiting approval</div>
                    <div className="text-xs text-slate-500">Tap to review and confirm</div>
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-amber-400 rotate-180" />
              </button>
            )}
            {pendingUserWds.length > 0 && (
              <button
                onClick={() => setTab('withdrawals')}
                className="w-full flex items-center justify-between p-4 rounded-2xl border border-blue-500/20 bg-blue-500/5 text-left hover:bg-blue-500/10 transition-all duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center">
                    <Wallet className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{pendingUserWds.length} user withdrawal{pendingUserWds.length !== 1 ? 's' : ''} pending</div>
                    <div className="text-xs text-slate-500">Tap to approve or reject</div>
                  </div>
                </div>
                <ArrowLeft className="w-4 h-4 text-blue-400 rotate-180" />
              </button>
            )}
          </div>

          {/* Affiliate + partner summary */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-3xl glass p-5">
              <div className="flex items-center gap-2 mb-3">
                <Gift className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-200">Affiliate Commissions</h3>
              </div>
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Pending</span>
                  <span className="text-amber-400 font-medium tabular-nums">${formatPrice(stats.pending_affiliate_commissions)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Paid Out</span>
                  <span className="text-emerald-400 font-medium tabular-nums">${formatPrice(stats.total_affiliate_commissions_paid)}</span>
                </div>
              </div>
            </div>
            <div className="rounded-3xl glass p-5">
              <div className="flex items-center gap-2 mb-3">
                <Zap className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-200">Partner Bonuses</h3>
              </div>
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Total Paid to Users</span>
                  <span className="text-blue-400 font-medium tabular-nums">${formatPrice(stats.total_partner_bonuses_paid)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Total Ad Impressions</span>
                  <span className="text-slate-300 font-medium tabular-nums">{stats.total_ad_impressions.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENTS TAB */}
      {tab === 'payments' && (
        <div className="space-y-4 animate-fade-in-up">
          {payments.length === 0 ? (
            <div className="rounded-3xl glass p-12 text-center">
              <CreditCard className="w-8 h-8 text-slate-600 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No subscription payments yet.</p>
            </div>
          ) : (
            <>
              {pendingPayments.length > 0 && (
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-400 mb-1">
                    <AlertTriangle className="w-4 h-4" /> Awaiting Your Approval
                  </div>
                  <p className="text-xs text-slate-400">Review each payment's transaction hash or PayPal ID, then confirm to activate the user's subscription.</p>
                </div>
              )}
              {payments.map((pay) => (
                <div key={pay.payment_id} className="rounded-3xl glass p-5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        pay.payment_method === 'paypal' ? 'bg-sky-500/15' : pay.payment_method === 'usdc' ? 'bg-blue-500/15' : 'bg-amber-500/15'
                      }`}>
                        {pay.payment_method === 'paypal' ? <Mail className="w-5 h-5 text-sky-400" /> : pay.payment_method === 'usdc' ? <DollarSign className="w-5 h-5 text-blue-400" /> : <Bitcoin className="w-5 h-5 text-amber-400" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-slate-100">{pay.email}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadgeClass(pay.status)}`}>{pay.status}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono">{pay.reference_code}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-slate-100 tabular-nums">${formatPrice(pay.amount_usd)}</div>
                      <div className="text-[10px] text-slate-500">{timeAgo(pay.created_at)}</div>
                    </div>
                  </div>

                  {(pay.tx_hash || pay.paypal_transaction_id) && (
                    <div className="mt-3 pt-3 border-t border-slate-800/60">
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                        {pay.tx_hash ? 'Transaction Hash' : 'PayPal Transaction ID'}
                      </div>
                      <code className="text-xs text-slate-300 font-mono break-all">
                        {pay.tx_hash ?? pay.paypal_transaction_id}
                      </code>
                    </div>
                  )}

                  {(pay.status === 'pending' || pay.status === 'submitted') && (
                    <div className="flex gap-2.5 mt-4">
                      <button
                        onClick={() => confirmPayment(pay.payment_id)}
                        disabled={actionLoading === pay.payment_id}
                        className="flex-1 py-2.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 rounded-xl hover:bg-emerald-500/20 hover:border-emerald-500/40 transition-all duration-200 flex items-center justify-center gap-1.5"
                      >
                        {actionLoading === pay.payment_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        Confirm Payment
                      </button>
                      <button
                        onClick={() => cancelPayment(pay.payment_id)}
                        disabled={actionLoading === pay.payment_id}
                        className="flex-1 py-2.5 text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/25 rounded-xl hover:bg-rose-500/20 transition-all duration-200 flex items-center justify-center gap-1.5"
                      >
                        <X className="w-3.5 h-3.5" /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="space-y-3 animate-fade-in-up">
          {users.length === 0 ? (
            <div className="rounded-3xl glass p-12 text-center">
              <Users className="w-8 h-8 text-slate-600 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No users yet.</p>
            </div>
          ) : (
            users.map((u) => (
              <div key={u.user_id} className="rounded-2xl glass p-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-800/60 border border-slate-700/60 flex items-center justify-center shrink-0">
                      {u.admin_flag ? <Crown className="w-4 h-4 text-amber-400" /> : <Users className="w-4 h-4 text-slate-400" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-slate-100">{u.email}</span>
                        {u.sub_status && (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${subStatusClass(u.sub_status)}`}>{u.sub_status}</span>
                        )}
                        {u.admin_flag && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">admin</span>}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Joined {new Date(u.created_at).toLocaleDateString()} {u.referral_code ? `• Code: ${u.referral_code}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-slate-200 tabular-nums">${formatPrice(u.total_paid)}</div>
                    <div className="text-[10px] text-slate-500">{u.payment_count} payment{u.payment_count !== 1 ? 's' : ''} • {u.streak_months}mo streak</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* WITHDRAWALS TAB — user withdrawal requests */}
      {tab === 'withdrawals' && (
        <div className="space-y-4 animate-fade-in-up">
          {userWithdrawals.length === 0 ? (
            <div className="rounded-3xl glass p-12 text-center">
              <Wallet className="w-8 h-8 text-slate-600 mx-auto mb-3" />
              <p className="text-sm text-slate-500">No user withdrawal requests yet.</p>
            </div>
          ) : (
            userWithdrawals.map((w) => (
              <div key={w.withdrawal_id} className="rounded-3xl glass p-5">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/60 flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5 text-slate-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-100">{w.email}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadgeClass(w.status)}`}>{w.status}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {timeAgo(w.created_at)} • via {w.payout_method === 'crypto' ? 'Crypto Wallet' : w.payout_method}
                      </div>
                    </div>
                  </div>
                  <div className="text-lg font-bold text-slate-100 tabular-nums">${formatPrice(Number(w.amount))}</div>
                </div>

                {/* Destination address for crypto withdrawals */}
                {w.status === 'pending' && w.payout_method === 'crypto' && w.crypto_wallet_address && (
                  <div className="mt-3 pt-3 border-t border-slate-800/60">
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Destination Wallet (EVM)</div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-xs text-amber-300 font-mono break-all bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-800/60">
                        {w.crypto_wallet_address}
                      </code>
                      <button
                        onClick={() => { navigator.clipboard.writeText(w.crypto_wallet_address!); }}
                        className="shrink-0 p-2 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 hover:bg-amber-500/20 transition-all"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-2">
                      <Clock className="w-3 h-3" />
                      Send USDT/USDC to this address. Funds typically arrive in 1-5 minutes after sending on BSC.
                    </div>
                  </div>
                )}

                {/* Destination email for PayPal withdrawals */}
                {w.status === 'pending' && w.payout_method === 'paypal' && w.paypal_email && (
                  <div className="mt-3 pt-3 border-t border-slate-800/60">
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">PayPal Email</div>
                    <code className="text-xs text-sky-300 font-mono bg-slate-900/60 px-3 py-2 rounded-lg border border-slate-800/60 block">
                      {w.paypal_email}
                    </code>
                  </div>
                )}

                {w.status === 'pending' && (
                  <div className="flex gap-2.5 mt-4">
                    <button
                      onClick={() => processUserWithdrawal(w.withdrawal_id, true)}
                      disabled={actionLoading === w.withdrawal_id}
                      className="flex-1 py-2.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 rounded-xl hover:bg-emerald-500/20 transition-all duration-200 flex items-center justify-center gap-1.5"
                    >
                      {actionLoading === w.withdrawal_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      Approve & Mark Paid
                    </button>
                    <button
                      onClick={() => processUserWithdrawal(w.withdrawal_id, false)}
                      disabled={actionLoading === w.withdrawal_id}
                      className="flex-1 py-2.5 text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/25 rounded-xl hover:bg-rose-500/20 transition-all duration-200 flex items-center justify-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" /> Reject (Refund)
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* CREATOR TAB — app revenue + creator withdrawals */}
      {tab === 'creator' && stats && (
        <div className="space-y-5 animate-fade-in-up">
          {/* Revenue breakdown */}
          <div className="relative overflow-hidden rounded-3xl glass p-7">
            <div className="absolute -right-12 -top-12 w-52 h-52 bg-amber-500/15 rounded-full blur-3xl animate-glow-pulse" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">Your App Revenue</span>
              </div>
              <div className="text-4xl font-bold shimmer-text tabular-nums">${formatPrice(totalAppRevenue)}</div>

              <div className="grid grid-cols-2 gap-3 mt-5">
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Subscriptions</span>
                  </div>
                  <div className="text-xl font-bold text-emerald-400 tabular-nums">${formatPrice(stats.total_subscription_revenue)}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{stats.confirmed_payments} confirmed payments</div>
                </div>
                <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Eye className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Ad Revenue (50%)</span>
                  </div>
                  <div className="text-xl font-bold text-blue-400 tabular-nums">${formatPrice(stats.total_ad_revenue_app_share)}</div>
                  <div className="text-[10px] text-slate-500 mt-1">{stats.total_ad_impressions.toLocaleString()} impressions</div>
                </div>
              </div>

              <button
                onClick={() => setShowCreatorWithdraw(true)}
                className="mt-5 w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 shadow-lg shadow-amber-500/25 hover:-translate-y-0.5 flex items-center justify-center gap-2"
              >
                <ArrowUpRight className="w-4 h-4" /> Withdraw App Revenue
              </button>
            </div>
          </div>

          {/* Creator withdrawal history */}
          <div className="rounded-3xl glass p-7">
            <h3 className="text-sm font-semibold text-slate-200 mb-4">Withdrawal History</h3>
            {creatorWithdrawals.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">No withdrawals yet. Tap "Withdraw App Revenue" above to cash out.</p>
            ) : (
              <div className="space-y-2">
                {creatorWithdrawals.map((cw) => (
                  <div key={cw.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      {timeAgo(cw.created_at)}
                    </span>
                    <span className="text-slate-300 font-medium tabular-nums">${formatPrice(Number(cw.amount))}</span>
                    <span className="text-slate-500 capitalize">{cw.payout_method}</span>
                    <span className={`flex items-center gap-1 ${cw.status === 'completed' ? 'text-emerald-400' : cw.status === 'pending' ? 'text-amber-400' : 'text-rose-400'}`}>
                      {cw.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                      {cw.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* How withdrawals work */}
          <div className="rounded-3xl glass p-5">
            <div className="flex items-start gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400/60 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <p className="font-semibold text-slate-300 mb-1">How app revenue withdrawals work:</p>
                <ol className="space-y-1 list-decimal list-inside">
                  <li>Submit a withdrawal request with your desired amount</li>
                  <li>USDT (BEP-20): funds sent to your Tether address on Binance Smart Chain — typically arrives in 1-5 minutes</li>
                  <li>PayPal: funds sent to your PayPal email — typically arrives within 1-2 business days</li>
                  <li>Withdrawal requests are logged and trackable in the history above</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Creator withdrawal modal */}
      {showCreatorWithdraw && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in-up" onClick={() => setShowCreatorWithdraw(false)}>
          <div className="glass rounded-3xl p-7 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-slate-100">Withdraw App Revenue</h3>
              <button onClick={() => setShowCreatorWithdraw(false)} className="text-slate-500 hover:text-slate-200 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Available app revenue: <span className="text-amber-400 font-semibold">${formatPrice(totalAppRevenue)}</span>
            </p>

            <div className="space-y-2.5 mb-4">
              {/* USDT BEP-20 — default/recommended */}
              <button
                onClick={() => setWithdrawMethod('usdt_bep20')}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl border transition-all duration-200 ${withdrawMethod === 'usdt_bep20' ? 'border-amber-500/40 bg-amber-500/5' : 'border-slate-800/60 bg-slate-950/40'}`}
              >
                <Bitcoin className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="text-left flex-1">
                  <div className="text-sm font-medium text-slate-200">USDT (BEP-20 / BSC)</div>
                  <div className="text-[10px] text-slate-500">Send to your Tether address</div>
                </div>
                {withdrawMethod === 'usdt_bep20' && <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />}
              </button>

              <button
                onClick={() => setWithdrawMethod('paypal')}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl border transition-all duration-200 ${withdrawMethod === 'paypal' ? 'border-amber-500/40 bg-amber-500/5' : 'border-slate-800/60 bg-slate-950/40'}`}
              >
                <Mail className="w-5 h-5 text-sky-400 shrink-0" />
                <div className="text-left flex-1">
                  <div className="text-sm font-medium text-slate-200">PayPal</div>
                  <div className="text-[10px] text-slate-500">Send to your PayPal email</div>
                </div>
                {withdrawMethod === 'paypal' && <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />}
              </button>
            </div>

            {/* Show destination address for USDT */}
            {withdrawMethod === 'usdt_bep20' && paymentConfig?.usdt_bep20_address && (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 mb-4">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1.5">Funds will be sent to (USDT BEP-20)</div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-amber-300 font-mono break-all">
                    {paymentConfig.usdt_bep20_address}
                  </code>
                  <button
                    onClick={copyAddress}
                    className="shrink-0 p-2.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/25 hover:bg-amber-500/25 transition-all duration-200"
                  >
                    {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex items-start gap-1.5 text-[10px] text-slate-500 mt-2">
                  <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                  This is your configured USDT BEP-20 receiving address. The withdrawal will be processed as a USDT transfer to this address on the Binance Smart Chain. Funds typically arrive in 1-5 minutes after processing.
                </div>
              </div>
            )}

            {/* Show PayPal email for PayPal */}
            {withdrawMethod === 'paypal' && paymentConfig?.paypal_email && (
              <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 mb-4">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1.5">Funds will be sent to (PayPal)</div>
                <code className="block px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-sky-300 font-mono break-all">
                  {paymentConfig.paypal_email}
                </code>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Amount (USD)</label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 transition-all"
              />
              {totalAppRevenue > 0 && (
                <button
                  onClick={() => setWithdrawAmount(totalAppRevenue.toFixed(2))}
                  className="mt-2 w-full py-2 rounded-lg text-xs font-medium glass text-slate-400 hover:text-slate-200 transition-all"
                >
                  Withdraw All (${formatPrice(totalAppRevenue)})
                </button>
              )}
            </div>

            <button
              onClick={submitCreatorWithdrawal}
              disabled={withdrawBusy || !withdrawAmount}
              className="mt-5 w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-semibold rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 transition-all duration-300"
            >
              {withdrawBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpRight className="w-4 h-4" />}
              Submit Withdrawal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl glass p-4">
      <div className="flex items-center gap-1.5 mb-2">{icon}<span className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</span></div>
      <div className="text-lg font-bold text-slate-200 tabular-nums">{value}</div>
    </div>
  );
}

function statusBadgeClass(status: string): string {
  if (status === 'confirmed' || status === 'completed') return 'bg-emerald-500/20 text-emerald-400';
  if (status === 'submitted' || status === 'pending') return 'bg-amber-500/20 text-amber-400';
  if (status === 'canceled' || status === 'rejected') return 'bg-rose-500/20 text-rose-400';
  return 'bg-slate-700/40 text-slate-400';
}

function subStatusClass(status: string): string {
  if (status === 'active') return 'bg-emerald-500/15 text-emerald-400';
  if (status === 'trial') return 'bg-blue-500/15 text-blue-400';
  if (status === 'canceled') return 'bg-rose-500/15 text-rose-400';
  if (status === 'paused') return 'bg-amber-500/15 text-amber-400';
  return 'bg-slate-700/40 text-slate-400';
}
