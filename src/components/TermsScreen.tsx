import { ArrowLeft, ScrollText } from 'lucide-react';

export function TermsScreen({ onBack }: { onBack: () => void }) {
  const sections = [
    {
      n: 1,
      title: 'Subscription Tier and Automated Billing',
      body: 'By enrolling in the Premium Smart Tracker Tier, you authorize an immediate monthly recurring charge of $9.99 (or equivalent value in supported stablecoins) to your linked PayPal account or digital Web3 wallet. Subscriptions automatically renew every 30 days unless explicitly canceled via the user dashboard at least 24 hours prior to the billing cycle.',
    },
    {
      n: 2,
      title: '3-Day Free Trial System',
      body: 'New users qualify for a one-time 3-Day Free Trial. A valid payment authorization is required at registration. If you do not cancel the trial within 72 hours of activation, your account will automatically convert to a paid Premium subscription, and your first monthly invoice will process immediately.',
    },
    {
      n: 3,
      title: '5% Baseline Cash-Back & Partner Bonus Eligibility Rules',
      body: 'To qualify for the 5% cash-back reward program and any coupled broker or app partner referral bonuses, users must maintain an unbroken, continuous subscription streak for a minimum threshold of six (6) consecutive months. Any cancellation, payment failure, account pause, or billing rejection instantly resets the streak counter to zero. The baseline 5% reward is calculated on the active monthly subscription payment received on or after the 6-month milestone date. Partner bonus metrics are aggregated dynamically depending on the active status configured in the administrator console.',
    },
    {
      n: 4,
      title: 'Disbursement and Gateway Conditions',
      body: 'Cash-back rewards are distributed via automated backend nodes. PayPal payouts are dispatched to the user-entered PayPal email address; the user assumes liability for typographical errors. Crypto payouts are distributed in USDC/USDT to the saved EVM wallet address; transaction validation rests on the blockchain record. The platform holds zero liability for processing delays originating from the PayPal network or distributed ledger congestion.',
    },
    {
      n: 5,
      title: 'Data Limitations and No-Investment Advice',
      body: 'All asset price tickers (Crypto, Forex, Stocks, Commodities) displayed within the application dashboard are sourced via public open-access APIs on a polling loop interval. This data is provided strictly for educational tracking purposes. The platform does not execute live market orders, is not an asset broker, and does not provide financial or investment advice.',
    },
  ];

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 transition-colors duration-200 group">
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to Markets
      </button>

      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl glass flex items-center justify-center">
          <ScrollText className="w-5 h-5 text-emerald-400" />
        </div>
        <h2 className="text-2xl font-bold text-slate-100 tracking-tight">Terms of Service</h2>
      </div>

      <div className="space-y-4">
        {sections.map((s, i) => (
          <div
            key={s.n}
            className="rounded-2xl glass p-6 animate-fade-in-up hover:border-slate-600/60 transition-all duration-300"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <h3 className="text-sm font-semibold text-slate-200 mb-2.5 flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/20 text-emerald-400 text-xs flex items-center justify-center font-bold">{s.n}</span>
              {s.title}
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">{s.body}</p>
          </div>
        ))}
      </div>

      <div className="text-center text-xs text-slate-600 pt-4">
        Smart Tracker — Founded by Joel Oakley
      </div>
    </div>
  );
}
