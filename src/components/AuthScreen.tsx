import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Loader2, Mail, Lock, TrendingUp, Zap, ShieldCheck, Gift } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { AmbientBackground } from '@/components/AmbientBackground';

export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const fn = mode === 'signin' ? signIn : signUp;
    const { error: err } = await fn(email.trim(), password);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <div className="min-h-screen text-slate-100 flex flex-col lg:flex-row">
      <AmbientBackground />

      {/* Left brand panel */}
      <div className="lg:w-1/2 relative overflow-hidden p-8 lg:p-14 flex flex-col justify-between min-h-[300px] lg:min-h-screen">
        {/* Extra vibrant orbs for the brand side */}
        <div className="absolute top-[10%] left-[5%] w-72 h-72 rounded-full blur-3xl opacity-30 animate-ambient" style={{ background: 'radial-gradient(circle, #10b981, transparent 70%)' }} />
        <div className="absolute bottom-[5%] right-[10%] w-80 h-80 rounded-full blur-3xl opacity-20 animate-ambient-2" style={{ background: 'radial-gradient(circle, #3b82f6, transparent 70%)' }} />

        <div className="relative">
          <div className="flex items-center gap-3">
            <Logo size="md" />
            <div>
              <h1 className="text-xl font-bold tracking-tight shimmer-text">Smart Tracker</h1>
              <p className="text-xs text-slate-400">Accurate Signals. Live Trade.</p>
            </div>
          </div>
        </div>

        <div className="relative hidden lg:block">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl glass flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="w-12 h-12 rounded-2xl glass flex items-center justify-center">
              <Zap className="w-6 h-6 text-blue-400" />
            </div>
            <div className="w-12 h-12 rounded-2xl glass flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-teal-400" />
            </div>
          </div>
          <h2 className="text-4xl font-bold leading-tight mb-4 tracking-tight">
            Live market signals.<br />
            <span className="shimmer-text">Automated cash-back rewards.</span>
          </h2>
          <p className="text-slate-400 max-w-md text-base leading-relaxed">
            Track crypto, forex, and more in real time. Link broker partners,
            stack bonus multipliers, and earn automated payouts on a 6-month streak.
          </p>

          <div className="mt-8 flex items-center gap-2 text-sm text-slate-400">
            <Gift className="w-4 h-4 text-emerald-400" />
            <span>3-day free trial — no charge for 72 hours</span>
          </div>
        </div>

        <div className="relative text-xs text-slate-600 hidden lg:block">
          Educational tracking only. Not investment advice.
        </div>
      </div>

      {/* Right form */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 lg:p-14 relative">
        <div className="w-full max-w-sm animate-fade-in-up">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <Logo size="sm" />
            <span className="font-bold shimmer-text">Smart Tracker</span>
          </div>

          <h2 className="text-2xl font-bold mb-1 tracking-tight">
            {mode === 'signup' ? 'Start your 3-day free trial' : 'Welcome back'}
          </h2>
          <p className="text-sm text-slate-400 mb-8">
            {mode === 'signup'
              ? 'No charge for 72 hours. Cancel anytime.'
              : 'Sign in to your Smart Tracker account.'}
          </p>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-2">Email</label>
              <div className="relative group">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-11 pr-4 py-3 glass rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/40 transition-all duration-200"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-2">Password</label>
              <div className="relative group">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-4 py-3 glass rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/40 transition-all duration-200"
                />
              </div>
            </div>

            {error && (
              <div className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3 animate-fade-in-up">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:-translate-y-0.5"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signup' ? 'Create account & start trial' : 'Sign in'}
            </button>
          </form>

          <p className="text-sm text-slate-400 mt-7 text-center">
            {mode === 'signup' ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(null); }}
              className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
            >
              {mode === 'signup' ? 'Sign in' : 'Start free trial'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
