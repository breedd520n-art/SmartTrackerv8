import { useEffect, useState } from 'react';
import { supabase, type Profile, type Subscription, type Invoice, type PartnerIntegration, type UserPartnerLink, type SubscriptionPayment } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { formatPrice } from '@/lib/format';
import { SubscriptionCheckout } from '@/components/SubscriptionCheckout';
import {
  ArrowLeft, CheckCircle2, Link2, ExternalLink, Loader2, Save,
  ShieldCheck, Sparkles, Wallet, Mail, Lock, Crown, X, Plus,
  Rocket, TrendingUp, Award, Shield, CreditCard, Clock,
  AlertCircle, Zap, Flame, Calendar,
} from 'lucide-react';

export function PremiumHub({ onBack }: { onBack: () => void }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [partners, setPartners] = useState<PartnerIntegration[]>([]);
  const [links, setLinks] = useState<UserPartnerLink[]>([]);
  const [loading, setLoading] = useState(true);

  const [method, setMethod] = useState<'paypal' | 'crypto'>('paypal');
  const [paypalEmail, setPaypalEmail] = useState('');
  const [cryptoWallet, setCryptoWallet] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [linkingPartner, setLinkingPartner] = useState<PartnerIntegration | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [linking, setLinking] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: p }, { data: s }, { data: inv }, { data: pr }, { data: ln }, { data: pays }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('subscriptions').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('invoices').select('*').eq('user_id', user.id).order('payment_date', { ascending: false }),
        supabase.from('partner_integrations').select('*').eq('is_active', true).order('partner_name'),
        supabase.from('user_partner_links').select('*').eq('user_id', user.id),
        supabase.from('subscription_payments').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      ]);
      setProfile(p as Profile | null);
      setSub(s as Subscription | null);
      setInvoices((inv as Invoice[]) ?? []);
      setPartners((pr as PartnerIntegration[]) ?? []);
      setLinks((ln as UserPartnerLink[]) ?? []);
      setPayments((pays as SubscriptionPayment[]) ?? []);
      if (p) {
        setMethod(p.preferred_payout_method);
        setPaypalEmail(p.paypal_email ?? '');
        setCryptoWallet(p.crypto_wallet_address ?? '');
      }
      setLoading(false);
    })();
  }, [user]);

  async function savePayout() {
    if (!user) return;
    setSaving(true);
    setSavedMsg(null);
    const { error } = await supabase
      .from('profiles')
      .update({
        preferred_payout_method: method,
        paypal_email: method === 'paypal' ? paypalEmail : null,
        crypto_wallet_address: method === 'crypto' ? cryptoWallet : null,
      })
      .eq('id', user.id);
    setSaving(false);
    if (error) {
      setSavedMsg(`Error: ${error.message}`);
    } else {
      setSavedMsg('Payout preferences saved.');
      setTimeout(() => setSavedMsg(null), 3000);
    }
  }

  async function linkPartner() {
    if (!user || !linkingPartner || !accountNumber.trim()) return;
    setLinking(true);
    const { data, error } = await supabase
      .from('user_partner_links')
      .insert({
        user_id: user.id,
        partner_id: linkingPartner.partner_id,
        external_account_number: accountNumber.trim(),
        verification_status: 'pending',
      })
      .select('*')
      .single();
    if (!error && data) {
      setLinks((l) => [...l, data as UserPartnerLink]);
      setLinkingPartner(null);
      setAccountNumber('');
    }
    setLinking(false);
  }

  async function unlinkPartner(linkId: string) {
    const { error } = await supabase.from('user_partner_links').delete().eq('link_id', linkId);
    if (!error) setLinks((l) => l.filter((x) => x.link_id !== linkId));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const streak = sub?.current_streak_months ?? 0;
  const streakTarget = 6;
  const streakPct = Math.min(100, (streak / streakTarget) * 100);
  const statusLabel =
    sub?.status === 'trial' ? 'Free Trial' :
    sub?.status === 'active' ? (sub?.tier === 'pro' ? 'Pro Premium' : 'Premium') :
    sub?.status === 'paused' ? 'Paused' : 'Canceled';

  const tierPrice = sub?.tier === 'pro'
    ? (sub?.billing_cycle === 'annual' ? '$199/yr' : '$19.99/mo')
    : (sub?.billing_cycle === 'annual' ? '$99/yr' : '$9.99/mo');

  const trialDaysLeft = sub?.status === 'trial' && sub.trial_end_date
    ? Math.max(0, Math.ceil((new Date(sub.trial_end_date).getTime() - Date.now()) / 86400000))
    : null;
  const trialUrgent = trialDaysLeft !== null && trialDaysLeft <= 3;
  const renewalDate = sub?.renews_at ? new Date(sub.renews_at) : null;
  const approvedLinks = links.filter((l) => l.verification_status === 'approved');
  const totalBonusRate = approvedLinks.reduce((sum, l) => {
    const p = partners.find((pp) => pp.partner_id === l.partner_id);
    return sum + (p?.bonus_payout_rate ?? 0);
  }, 0);
  const totalCashbackPct = 0.05 + totalBonusRate;
  const lifetimeBonus = links.reduce((s, l) => s + Number(l.total_bonus_paid_out), 0);
  const pendingPayments = payments.filter((p) => p.status === 'pending' || p.status === 'submitted');

  async function reloadPayments() {
    if (!user) return;
    const { data: pays } = await supabase
      .from('subscription_payments')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    setPayments((pays as SubscriptionPayment[]) ?? []);
    const { data: s } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    setSub(s as Subscription | null);
    const { data: inv } = await supabase
      .from('invoices')
      .select('*')
      .eq('user_id', user.id)
      .order('payment_date', { ascending: false });
    setInvoices((inv as Invoice[]) ?? []);
  }

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-bold text-slate-100 tracking-tight">Premium Hub</h1>
      </div>

      {/* Go Live section */}
      <div className="relative overflow-hidden rounded-3xl glass p-7 animate-fade-in-up">
        <div className="absolute -right-12 -top-12 w-52 h-52 bg-emerald-500/15 rounded-full blur-3xl animate-glow-pulse" />
        <div className="absolute -left-8 -bottom-12 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl animate-glow-pulse" style={{ animationDelay: '2s' }} />
        <div className="relative">
          <div className="flex items-center gap-2 mb-2">
            <Rocket className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Go Live</span>
          </div>
          <h2 className="text-xl font-bold text-slate-100 mb-2">Trade Real Assets Through Partner Brokers</h2>
          <p className="text-sm text-slate-400 leading-relaxed max-w-lg">
            Practice risk-free in the paper terminal, then transition to a regulated broker and earn cash-back on every trade you place.
          </p>

          {/* 3-step pathway */}
          <div className="grid sm:grid-cols-3 gap-3 mt-5">
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center text-xs font-bold text-emerald-400">1</span>
                <TrendingUp className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="text-xs font-semibold text-slate-200">Practice in Terminal</div>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Build confidence with $100K virtual funds. Test strategies risk-free.</p>
            </div>
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-400">2</span>
                <Link2 className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="text-xs font-semibold text-slate-200">Link a Broker</div>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Connect your regulated broker account below to activate cash-back rewards.</p>
            </div>
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-lg bg-amber-500/15 border border-amber-500/20 flex items-center justify-center text-xs font-bold text-amber-400">3</span>
                <Award className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="text-xs font-semibold text-slate-200">Earn Cash-Back</div>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">Get up to 8% back on every trade, paid to your PayPal or crypto wallet.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4 text-xs text-slate-500">
            <Shield className="w-3.5 h-3.5 text-emerald-400/60" />
            All partner brokers are independently regulated. Smart Tracker never holds your funds — you trade directly with the broker.
          </div>
        </div>
      </div>

      {/* Status header */}
      <div className="relative overflow-hidden rounded-3xl glass p-7 animate-fade-in-up">
        <div className="absolute -right-12 -top-12 w-48 h-48 bg-emerald-500/15 rounded-full blur-3xl animate-glow-pulse" />
        <div className="absolute -left-8 -bottom-12 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl animate-glow-pulse" style={{ animationDelay: '2s' }} />
        <div className="relative flex items-center justify-between flex-wrap gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Crown className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">{statusLabel}</span>
              {sub?.tier === 'pro' && sub?.status === 'active' && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-500/25 px-1.5 py-0.5 rounded">PRO</span>
              )}
            </div>
            <h2 className="text-3xl font-bold text-slate-100">{sub?.status === 'active' ? tierPrice : '$9.99/mo'}</h2>
            <p className="text-sm text-slate-400 mt-1">
              {sub?.status === 'trial' && sub.trial_end_date
                ? `Trial ends ${new Date(sub.trial_end_date).toLocaleDateString()}`
                : sub?.status === 'active'
                  ? renewalDate
                    ? `${sub?.tier === 'pro' ? 'Pro' : 'Basic'} ${sub?.billing_cycle === 'annual' ? 'annual' : 'monthly'} — renews ${renewalDate.toLocaleDateString()}`
                    : 'Premium subscription active'
                  : 'Premium subscription'}
            </p>
            {sub?.status === 'trial' && trialDaysLeft !== null && (
              <div className={`mt-3 flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium animate-fade-in-up ${
                trialUrgent
                  ? 'bg-rose-500/10 border border-rose-500/30 text-rose-300'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-300'
              }`}>
                {trialUrgent
                  ? <Flame className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                  : <Clock className="w-3.5 h-3.5 shrink-0" />}
                {trialDaysLeft === 0
                  ? 'Your trial ends today — upgrade now to keep your signals!'
                  : trialDaysLeft === 1
                    ? 'Only 1 day left in your trial — don\'t lose access!'
                    : `${trialDaysLeft} days left in your free trial`}
              </div>
            )}
            {sub?.status === 'trial' && (
              <button
                onClick={() => setShowCheckout(true)}
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 shadow-lg shadow-emerald-500/25"
              >
                <CreditCard className="w-4 h-4" /> Upgrade Now
              </button>
            )}
            {sub?.status === 'active' && sub?.tier === 'basic' && (
              <button
                onClick={() => setShowCheckout(true)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/25 text-xs font-semibold hover:bg-amber-500/20 transition-all duration-200"
              >
                <Crown className="w-3.5 h-3.5" /> Upgrade to Pro
              </button>
            )}
            {pendingPayments.length > 0 && (
              <div className="mt-3 inline-flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                <Clock className="w-3.5 h-3.5 animate-pulse" />
                Payment pending verification ({pendingPayments.length})
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 uppercase tracking-wider">Total Cash-Back Rate</div>
            <div className="text-4xl font-bold shimmer-text tabular-nums mt-1">
              {(totalCashbackPct * 100).toFixed(0)}%
            </div>
            <div className="text-xs text-slate-500 mt-1">{approvedLinks.length} partner bonus{approvedLinks.length !== 1 ? 'es' : ''} active</div>
          </div>
        </div>
      </div>

      {/* Streak progress */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '80ms' }}>
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center">
            <Lock className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">5% Baseline Cash-Back Tracker</h3>
            <p className="text-xs text-slate-500">Progress to next automated payout split</p>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2.5">
          <span>Continuous subscription streak</span>
          <span className="tabular-nums font-medium text-slate-300">{streak} / {streakTarget} months</span>
        </div>
        <div className="h-3.5 bg-slate-800/60 rounded-full overflow-hidden ring-1 ring-slate-700/30">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500 rounded-full transition-all duration-1000 ease-out relative"
            style={{ width: `${streakPct}%` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-glow-pulse" />
          </div>
        </div>
        {/* Month dots */}
        <div className="flex justify-between mt-4 px-1">
          {Array.from({ length: streakTarget }, (_, i) => (
            <div key={i} className={`w-2 h-2 rounded-full transition-colors duration-500 ${i < streak ? 'bg-emerald-400' : 'bg-slate-700'}`} />
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-4">
          {streak >= streakTarget
            ? 'Streak complete — automated cash-back unlocked on your next billing cycle.'
            : `Keep your subscription active for ${streakTarget - streak} more month${streakTarget - streak !== 1 ? 's' : ''} to unlock automated payouts.`}
        </p>
      </div>

      {/* Partner matrix */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '160ms' }}>
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center">
            <Link2 className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Active Broker & App Partner Matrix</h3>
            <p className="text-xs text-slate-500">Link accounts to inject dynamic bonus rewards into your payout.</p>
          </div>
        </div>

        <div className="space-y-4 mt-5">
          {partners.map((p, i) => {
            const link = links.find((l) => l.partner_id === p.partner_id);
            return (
              <div
                key={p.partner_id}
                className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-5 hover:border-slate-700/60 transition-all duration-300 animate-fade-in-up"
                style={{ animationDelay: `${200 + i * 80}ms` }}
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-100">{p.partner_name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 capitalize">{p.integration_type}</span>
                      {link && (
                        <span className={`text-xs px-2 py-0.5 rounded-full capitalize border ${
                          link.verification_status === 'approved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                          link.verification_status === 'pending' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                          'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        }`}>
                          {link.verification_status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1.5">{p.bonus_display_text}</p>
                    <p className="text-xs text-emerald-400 mt-1 font-medium">
                      +{(p.bonus_payout_rate * 100).toFixed(1)}% bonus payout rate
                    </p>
                  </div>
                  <a
                    href={p.referral_link_template}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-slate-400 hover:text-emerald-400 transition-colors flex items-center gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open account
                  </a>
                </div>
                {link ? (
                  <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-slate-800/60">
                    <div className="text-xs text-slate-400">
                      Account: <span className="text-slate-300 font-mono">{link.external_account_number}</span>
                      <span className="text-slate-500"> • Bonus paid: ${formatPrice(Number(link.total_bonus_paid_out))}</span>
                    </div>
                    <button onClick={() => unlinkPartner(link.link_id)} className="text-xs text-slate-500 hover:text-rose-400 transition-colors duration-200 flex items-center gap-1">
                      <X className="w-3 h-3" /> Disconnect
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2.5 mt-4">
                    <button
                      onClick={() => { setLinkingPartner(p); setAccountNumber(''); }}
                      className="flex-1 py-2.5 text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 rounded-xl hover:bg-emerald-500/20 hover:border-emerald-500/40 transition-all duration-200 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" /> Link Account
                    </button>
                    <a
                      href={p.referral_link_template}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 text-xs font-semibold bg-slate-800/60 text-slate-300 border border-slate-700/60 rounded-xl hover:bg-slate-700/60 transition-all duration-200 flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Visit Platform
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {lifetimeBonus > 0 && (
          <div className="mt-5 text-xs text-slate-400 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Lifetime bonus paid out: <span className="text-emerald-400 font-semibold">${formatPrice(lifetimeBonus)}</span>
          </div>
        )}
      </div>

      {/* Payout routing */}
      <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '240ms' }}>
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/20 flex items-center justify-center">
            <Wallet className="w-4 h-4 text-teal-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Payout Routing Configuration</h3>
            <p className="text-xs text-slate-500">Choose where your cash-back rewards are sent.</p>
          </div>
        </div>

        <div className="space-y-3">
          <label className={`flex items-center gap-4 p-5 rounded-2xl border cursor-pointer transition-all duration-300 ${
            method === 'paypal' ? 'border-emerald-500/40 bg-emerald-500/5 shadow-lg shadow-emerald-500/10' : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
          }`}>
            <input type="radio" checked={method === 'paypal'} onChange={() => setMethod('paypal')} className="accent-emerald-500" />
            <div className="w-10 h-10 rounded-xl bg-slate-800/60 flex items-center justify-center">
              <Mail className="w-4 h-4 text-slate-400" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-200">PayPal Gateway</div>
              {method === 'paypal' && (
                <input
                  type="email"
                  value={paypalEmail}
                  onChange={(e) => setPaypalEmail(e.target.value)}
                  placeholder="paypal_email@domain.com"
                  className="mt-2.5 w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all duration-200"
                />
              )}
            </div>
          </label>

          <label className={`flex items-center gap-4 p-5 rounded-2xl border cursor-pointer transition-all duration-300 ${
            method === 'crypto' ? 'border-emerald-500/40 bg-emerald-500/5 shadow-lg shadow-emerald-500/10' : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
          }`}>
            <input type="radio" checked={method === 'crypto'} onChange={() => setMethod('crypto')} className="accent-emerald-500" />
            <div className="w-10 h-10 rounded-xl bg-slate-800/60 flex items-center justify-center">
              <Wallet className="w-4 h-4 text-slate-400" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-200">Crypto Wallet (EVM)</div>
              {method === 'crypto' && (
                <input
                  type="text"
                  value={cryptoWallet}
                  onChange={(e) => setCryptoWallet(e.target.value)}
                  placeholder="0x71C...3A90"
                  className="mt-2.5 w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-700/60 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all duration-200"
                />
              )}
            </div>
          </label>
        </div>

        <button
          onClick={savePayout}
          disabled={saving}
          className="mt-5 w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:-translate-y-0.5"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Payout Preferences
        </button>
        {savedMsg && (
          <div className={`mt-3 text-xs px-4 py-3 rounded-xl animate-fade-in-up ${savedMsg.startsWith('Error') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
            {savedMsg}
          </div>
        )}
      </div>

      {/* Payment history */}
      {payments.length > 0 && (
        <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '280ms' }}>
          <h3 className="text-sm font-semibold text-slate-200 mb-4">Payment History</h3>
          <div className="space-y-2">
            {payments.map((pay) => (
              <div key={pay.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-400">{new Date(pay.created_at).toLocaleDateString()}</span>
                <span className="text-slate-300 font-mono text-[10px]">{pay.reference_code}</span>
                <span className="text-slate-300 font-medium">
                  ${formatPrice(Number(pay.amount_usd))} {pay.payment_method.toUpperCase()}
                </span>
                <span className={`flex items-center gap-1 capitalize ${
                  pay.status === 'confirmed' ? 'text-emerald-400' :
                  pay.status === 'submitted' ? 'text-amber-400' :
                  pay.status === 'canceled' ? 'text-rose-400' : 'text-slate-500'
                }`}>
                  {pay.status === 'confirmed' && <CheckCircle2 className="w-3 h-3" />}
                  {pay.status === 'submitted' && <Clock className="w-3 h-3" />}
                  {pay.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Billing history */}
      {invoices.length > 0 && (
        <div className="rounded-3xl glass p-7 animate-fade-in-up" style={{ animationDelay: '320ms' }}>
          <h3 className="text-sm font-semibold text-slate-200 mb-4">Billing History</h3>
          <div className="space-y-2">
            {invoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between text-xs py-3 border-b border-slate-800/60 last:border-0">
                <span className="text-slate-400">{new Date(inv.payment_date).toLocaleDateString()}</span>
                <span className="text-slate-300 font-medium">${formatPrice(Number(inv.amount_paid))} {inv.payment_currency}</span>
                <span className={`flex items-center gap-1 ${inv.cashback_processed ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {inv.cashback_processed && <CheckCircle2 className="w-3 h-3" />}
                  {inv.cashback_processed ? 'Cash-back paid' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-xs text-slate-500 justify-center">
        <ShieldCheck className="w-3.5 h-3.5" />
        Educational tracking only. Not investment advice.
      </div>

      {/* Link partner modal */}
      {linkingPartner && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in-up" onClick={() => setLinkingPartner(null)}>
          <div className="glass rounded-3xl p-7 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-slate-100">Link {linkingPartner.partner_name} account</h3>
              <button onClick={() => setLinkingPartner(null)} className="text-slate-500 hover:text-slate-200 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-5 leading-relaxed">
              Enter your account number on {linkingPartner.partner_name}. It will be submitted for verification.
            </p>
            <input
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="Account number / ID"
              className="w-full px-4 py-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all duration-200"
            />
            <button
              onClick={linkPartner}
              disabled={linking || !accountNumber.trim()}
              className="mt-5 w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 transition-all duration-300"
            >
              {linking && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit for Verification
            </button>
          </div>
        </div>
      )}
      {/* Subscription checkout modal */}
      <SubscriptionCheckout
        open={showCheckout}
        onClose={() => setShowCheckout(false)}
        onPaymentSubmitted={reloadPayments}
      />
    </div>
  );
}
