import { useEffect, useState } from 'react';
import { supabase, type MerchantPaymentConfig, type SubscriptionPayment } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { formatPrice } from '@/lib/format';
import {
  X, Copy, Check, Loader2, Wallet, Mail, Bitcoin, ShieldCheck,
  Clock, AlertCircle, CheckCircle2, ArrowUpRight, DollarSign,
  Crown, Zap, TrendingUp, Sparkles, ChevronRight,
} from 'lucide-react';

type Tier = 'basic' | 'pro';
type BillingCycle = 'monthly' | 'annual';

type Props = {
  open: boolean;
  onClose: () => void;
  onPaymentSubmitted: () => void;
};

export function SubscriptionCheckout({ open, onClose, onPaymentSubmitted }: Props) {
  const { user } = useAuth();
  const [config, setConfig] = useState<MerchantPaymentConfig | null>(null);
  const [tier, setTier] = useState<Tier>('basic');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [method, setMethod] = useState<'usdt_bep20' | 'usdc' | 'paypal'>('usdt_bep20');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [payment, setPayment] = useState<SubscriptionPayment | null>(null);
  const [txHash, setTxHash] = useState('');
  const [paypalTxnId, setPaypalTxnId] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      setError(null);
      const { data: funcData, error: funcError } = await supabase.functions.invoke('verify-payment', {
        body: JSON.stringify({ action: 'get_config' }),
      });
      if (funcError) {
        setError('Could not load payment configuration. Please try again.');
        setLoading(false);
        return;
      }
      setConfig(funcData as MerchantPaymentConfig);
      setLoading(false);
    })();
  }, [open]);

  // Compute price based on tier + cycle
  const price = config
    ? tier === 'pro' && billingCycle === 'annual'
      ? config.annual_pro_price_usd
      : tier === 'pro' && billingCycle === 'monthly'
        ? config.pro_monthly_price_usd
        : tier === 'basic' && billingCycle === 'annual'
          ? config.annual_basic_price_usd
          : config.subscription_price_usd
    : 9.99;

  const monthlyEquivalent = billingCycle === 'annual' ? price / 12 : price;
  const savings = billingCycle === 'annual'
    ? tier === 'pro'
      ? config ? config.pro_monthly_price_usd * 12 - config.annual_pro_price_usd : 0
      : config ? config.subscription_price_usd * 12 - config.annual_basic_price_usd : 0
    : 0;
  const savingsPct = billingCycle === 'annual'
    ? tier === 'pro'
      ? Math.round((savings / (config ? config.pro_monthly_price_usd * 12 : 1)) * 100)
      : Math.round((savings / (config ? config.subscription_price_usd * 12 : 1)) * 100)
    : 0;

  async function createPayment() {
    if (!user) return;
    setCreating(true);
    setError(null);
    const { data, error: funcError } = await supabase.functions.invoke('verify-payment', {
      body: JSON.stringify({
        action: 'create_payment',
        user_id: user.id,
        payment_method: method,
        tier,
        billing_cycle: billingCycle,
      }),
    });
    setCreating(false);
    if (funcError) {
      setError('Could not create payment request. Please try again.');
      return;
    }
    setPayment((data as { payment: SubscriptionPayment }).payment);
  }

  async function submitPayment() {
    if (!user || !payment) return;
    setSubmitting(true);
    setError(null);
    const { error: funcError } = await supabase.functions.invoke('verify-payment', {
      body: JSON.stringify({
        action: 'submit_payment',
        payment_id: payment.id,
        user_id: user.id,
        tx_hash: method !== 'paypal' ? txHash.trim() || undefined : undefined,
        paypal_transaction_id: method === 'paypal' ? paypalTxnId.trim() || undefined : undefined,
      }),
    });
    setSubmitting(false);
    if (funcError) {
      setError('Could not submit payment. Please check your details and try again.');
      return;
    }
    setSubmitted(true);
    onPaymentSubmitted();
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2500);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in-up" onClick={onClose}>
      <div className="glass rounded-3xl p-7 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-slate-100">Upgrade to Premium</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          </div>
        )}

        {error && (
          <div className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3 mb-4 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* TIER + BILLING SELECTION — shown before payment creation */}
        {!loading && !payment && !submitted && config && (
          <>
            {/* Tier selection */}
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Choose Your Plan</p>
            <div className="space-y-2.5 mb-5">
              {/* Basic tier */}
              <button
                onClick={() => setTier('basic')}
                className={`w-full text-left p-5 rounded-2xl border transition-all duration-200 ${
                  tier === 'basic'
                    ? 'border-emerald-500/40 bg-emerald-500/5 shadow-lg shadow-emerald-500/10'
                    : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      tier === 'basic' ? 'bg-emerald-500/15' : 'bg-slate-800/60'
                    }`}>
                      <TrendingUp className={`w-5 h-5 ${tier === 'basic' ? 'text-emerald-400' : 'text-slate-500'}`} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-100">Basic</div>
                      <div className="text-xs text-slate-500">Signals, markets, paper trading</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-slate-100 tabular-nums">
                      ${formatPrice(billingCycle === 'annual' ? config.annual_basic_price_usd : config.subscription_price_usd)}
                    </div>
                    <div className="text-[10px] text-slate-500">{billingCycle === 'annual' ? '/year' : '/month'}</div>
                  </div>
                </div>
                {tier === 'basic' && (
                  <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-wrap gap-1.5">
                    {['All trade signals', 'Live market data', 'Paper trading terminal', '5% cash-back rewards', 'Ad revenue earnings'].map((f) => (
                      <span key={f} className="text-[10px] text-slate-400 bg-slate-800/40 px-2 py-0.5 rounded-md flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" /> {f}
                      </span>
                    ))}
                  </div>
                )}
              </button>

              {/* Pro tier */}
              <button
                onClick={() => setTier('pro')}
                className={`w-full text-left p-5 rounded-2xl border transition-all duration-200 relative overflow-hidden ${
                  tier === 'pro'
                    ? 'border-amber-500/40 bg-amber-500/5 shadow-lg shadow-amber-500/10'
                    : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                {tier === 'pro' && (
                  <div className="absolute top-0 right-0 px-2.5 py-1 bg-gradient-to-r from-amber-500 to-orange-500 text-[9px] font-bold uppercase tracking-wider text-white rounded-bl-xl">
                    Best Value
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      tier === 'pro' ? 'bg-amber-500/15' : 'bg-slate-800/60'
                    }`}>
                      <Crown className={`w-5 h-5 ${tier === 'pro' ? 'text-amber-400' : 'text-slate-500'}`} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">Pro</span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">Premium</span>
                      </div>
                      <div className="text-xs text-slate-500">Everything in Basic + advanced tools</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-slate-100 tabular-nums">
                      ${formatPrice(billingCycle === 'annual' ? config.annual_pro_price_usd : config.pro_monthly_price_usd)}
                    </div>
                    <div className="text-[10px] text-slate-500">{billingCycle === 'annual' ? '/year' : '/month'}</div>
                  </div>
                </div>
                {tier === 'pro' && (
                  <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-wrap gap-1.5">
                    {['Priority AI signals', 'Advanced charting', 'Unlimited portfolio alerts', '8% cash-back rewards', '2x ad revenue rate', 'Early feature access'].map((f) => (
                      <span key={f} className="text-[10px] text-amber-300/80 bg-amber-500/10 px-2 py-0.5 rounded-md flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5 text-amber-400" /> {f}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            </div>

            {/* Billing cycle toggle */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/60 border border-slate-800/60 mb-5">
              <button
                onClick={() => setBillingCycle('monthly')}
                className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  billingCycle === 'monthly' ? 'bg-slate-800 text-slate-100' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBillingCycle('annual')}
                className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-1.5 ${
                  billingCycle === 'annual' ? 'bg-gradient-to-r from-emerald-500/20 to-blue-500/20 text-emerald-300 border border-emerald-500/30' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                Annual
                <span className="text-[9px] font-bold uppercase bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                  Save {savingsPct > 0 ? `${savingsPct}%` : '17%'}
                </span>
              </button>
            </div>

            {billingCycle === 'annual' && savings > 0 && (
              <div className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5 mb-4 flex items-center gap-2 animate-fade-in-up">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                You save <span className="font-bold">${formatPrice(savings)}</span> per year — that's {Math.round(savings / (tier === 'pro' ? config.pro_monthly_price_usd : config.subscription_price_usd))} months free!
              </div>
            )}

            {/* Price summary */}
            <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-4 mb-5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">{tier === 'pro' ? 'Pro' : 'Basic'} plan • {billingCycle === 'annual' ? 'Annual' : 'Monthly'}</span>
                <span className="text-slate-300 tabular-nums">${formatPrice(price)}</span>
              </div>
              {billingCycle === 'annual' && (
                <div className="flex items-center justify-between text-xs mt-1.5">
                  <span className="text-slate-500">Equivalent monthly</span>
                  <span className="text-emerald-400 tabular-nums">${formatPrice(monthlyEquivalent)}/mo</span>
                </div>
              )}
              <div className="border-t border-slate-800/60 mt-2.5 pt-2.5 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">Total due today</span>
                <span className="text-xl font-bold text-emerald-400 tabular-nums">${formatPrice(price)}</span>
              </div>
            </div>

            {/* Payment method selection */}
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Payment Method</p>
            <div className="space-y-2.5 mb-5">
              <button
                onClick={() => setMethod('usdt_bep20')}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl border transition-all duration-200 ${
                  method === 'usdt_bep20' ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                  <Bitcoin className="w-5 h-5 text-amber-400" />
                </div>
                <div className="text-left flex-1">
                  <div className="text-sm font-medium text-slate-200">USDT (BEP-20 / BSC)</div>
                  <div className="text-xs text-slate-500">Tether on Binance Smart Chain</div>
                </div>
                {method === 'usdt_bep20' && <Check className="w-4 h-4 text-emerald-400" />}
              </button>

              <button
                onClick={() => setMethod('usdc')}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl border transition-all duration-200 ${
                  method === 'usdc' ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-blue-400" />
                </div>
                <div className="text-left flex-1">
                  <div className="text-sm font-medium text-slate-200">USDC</div>
                  <div className="text-xs text-slate-500">USD Coin (EVM)</div>
                </div>
                {method === 'usdc' && <Check className="w-4 h-4 text-emerald-400" />}
              </button>

              <button
                onClick={() => setMethod('paypal')}
                className={`w-full flex items-center gap-3 p-4 rounded-2xl border transition-all duration-200 ${
                  method === 'paypal' ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800/60 bg-slate-950/40 hover:border-slate-700'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 flex items-center justify-center">
                  <Mail className="w-5 h-5 text-sky-400" />
                </div>
                <div className="text-left flex-1">
                  <div className="text-sm font-medium text-slate-200">PayPal</div>
                  <div className="text-xs text-slate-500">Send to PayPal email</div>
                </div>
                {method === 'paypal' && <Check className="w-4 h-4 text-emerald-400" />}
              </button>
            </div>

            <button
              onClick={createPayment}
              disabled={creating}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:-translate-y-0.5 transition-all duration-300"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue to Payment
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Payment instructions — after payment record created */}
        {!loading && payment && !submitted && config && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3 flex items-center gap-2">
              <Crown className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs text-slate-300">
                Paying for <span className="font-semibold text-emerald-400">{tier === 'pro' ? 'Pro' : 'Basic'} {billingCycle === 'annual' ? 'Annual' : 'Monthly'}</span> — ${formatPrice(price)}
              </span>
            </div>

            {method !== 'paypal' ? (
              <>
                <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Wallet className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm font-semibold text-slate-200">
                      Send {method === 'usdt_bep20' ? 'USDT (BEP-20)' : 'USDC'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                        {method === 'usdt_bep20' ? 'USDT BEP-20 Address' : 'USDC Address'}
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-emerald-300 font-mono break-all">
                          {method === 'usdt_bep20' ? config.usdt_bep20_address : config.usdc_address}
                        </code>
                        <button
                          onClick={() => copy(method === 'usdt_bep20' ? config.usdt_bep20_address : config.usdc_address, 'address')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'address' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Amount</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-slate-200 font-mono">
                          ${formatPrice(price)} USD worth of {method === 'usdt_bep20' ? 'USDT' : 'USDC'}
                        </code>
                        <button
                          onClick={() => copy(formatPrice(price), 'amount')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'amount' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Reference Code (include in memo)</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-amber-300 font-mono">
                          {payment.reference_code}
                        </code>
                        <button
                          onClick={() => copy(payment.reference_code, 'ref')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'ref' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-500 px-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Send only {method === 'usdt_bep20' ? 'USDT on BEP-20 (BSC) network' : 'USDC'} to this address.
                    Include the reference code in the transaction memo if possible, then paste your transaction hash below.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">Transaction Hash</label>
                  <input
                    type="text"
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-4 py-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all duration-200"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-800/60 bg-slate-950/40 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Mail className="w-4 h-4 text-sky-400" />
                    <span className="text-sm font-semibold text-slate-200">PayPal Payment</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Send PayPal Payment To</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-sky-300 font-mono break-all">
                          {config.paypal_email}
                        </code>
                        <button
                          onClick={() => copy(config.paypal_email, 'email')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'email' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Amount</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-slate-200 font-mono">
                          ${formatPrice(price)} USD
                        </code>
                        <button
                          onClick={() => copy(formatPrice(price), 'amount')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'amount' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Reference Code (add as note)</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700/60 text-xs text-amber-300 font-mono">
                          {payment.reference_code}
                        </code>
                        <button
                          onClick={() => copy(payment.reference_code, 'ref')}
                          className="shrink-0 p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/25 transition-all duration-200"
                        >
                          {copied === 'ref' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <a
                    href={`https://www.paypal.com/send/?payto=${encodeURIComponent(config.paypal_email)}&amount=${price}&currency=USD`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 w-full py-3 bg-sky-500/15 text-sky-400 border border-sky-500/25 rounded-xl text-sm font-semibold hover:bg-sky-500/25 transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    Open PayPal <ArrowUpRight className="w-4 h-4" />
                  </a>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-500 px-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Send ${formatPrice(price)} USD to the PayPal email above. Add the reference code as a note,
                    then paste your PayPal transaction ID below after sending.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">PayPal Transaction ID</label>
                  <input
                    type="text"
                    value={paypalTxnId}
                    onChange={(e) => setPaypalTxnId(e.target.value)}
                    placeholder="e.g. 1X234567AB890123C"
                    className="w-full px-4 py-3 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all duration-200"
                  />
                </div>
              </>
            )}

            <button
              onClick={submitPayment}
              disabled={submitting || (method !== 'paypal' ? !txHash.trim() : !paypalTxnId.trim())}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all duration-300"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              I've Sent the Payment
            </button>
          </div>
        )}

        {/* Success state */}
        {!loading && submitted && (
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            </div>
            <h3 className="text-base font-semibold text-slate-100 mb-2">Payment Submitted!</h3>
            <p className="text-sm text-slate-400 max-w-sm mx-auto mb-5 leading-relaxed">
              Your {tier === 'pro' ? 'Pro' : 'Basic'} {billingCycle === 'annual' ? 'annual' : 'monthly'} subscription will be activated within minutes
              once the transaction is confirmed.
            </p>
            <div className="inline-flex items-center gap-2 text-xs text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5">
              <Clock className="w-3.5 h-3.5" />
              Reference: {payment?.reference_code}
            </div>
            <button
              onClick={onClose}
              className="mt-5 w-full py-3 bg-slate-800/60 text-slate-300 border border-slate-700/60 rounded-xl text-sm font-medium hover:bg-slate-700/60 transition-all duration-200"
            >
              Close
            </button>
          </div>
        )}

        {/* Trust footer */}
        {!submitted && (
          <div className="flex items-center gap-1.5 text-[10px] text-slate-600 justify-center mt-5">
            <ShieldCheck className="w-3 h-3" />
            Payments are verified manually. Your subscription activates upon confirmation.
          </div>
        )}
      </div>
    </div>
  );
}
