import { useState, type FormEvent } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  Eye,
  EyeOff,
  Gift,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { AmbientBackground } from '@/components/AmbientBackground';

export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    const action = mode === 'signin' ? signIn : signUp;
    const { error: authError } = await action(email.trim(), password);

    setBusy(false);
    if (authError) setError(authError);
  }

  return (
    <div className="min-h-screen text-slate-100 flex flex-col lg:flex-row">
      <AmbientBackground />

      <div className="lg:w-1/2 relative overflow-hidden p-8 lg:p-14 flex flex-col justify-between min-h-[300px] lg:min-h-screen">
        <div className="relative">
          <div className="flex items-center gap-3">
            <Logo size="md" />
            <div>
              <h1 className="text-xl font-bold tracking-tight shimmer-text">Smart Tracker</h1>
              <p className="text-xs text-slate-400">Accurate Signals. Live Trade.</p>
            </div>
          </div>
        </div>

        <div className="relative hidden lg:block max-w-xl">
          <div className="flex items-center gap-2 text-sm text-slate-400 mb-8">
            <Gift className="w-4 h-4 text-emerald-400" />
            <span>3-day free trial, no charge for 72 hours</span>
          </div>
          <h2 className="text-4xl font-bold leading-tight tracking-tight">
            Live market signals.
            <br />
            <span className="shimmer-text">Automated cash-back rewards.</span>
          </h2>
          <p className="text-slate-400 mt-5 max-w-md leading-relaxed">
            Track crypto, forex, and more in real time. Link broker partners,
            stack bonus multipliers, and earn automated payouts.
          </p>
          <div className="mt-8 flex items-center gap-3 text-slate-400 text-sm">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>Real-time dashboards</span>
            <Zap className="w-4 h-4 text-blue-400 ml-3" />
            <span>Fast alerts</span>
            <ShieldCheck className="w-4 h-4 text-teal-400 ml-3" />
            <span>Secure access</span>
          </div>
        </div>

        <p className="relative text-xs text-slate-500 hidden lg:block">
          Educational tracking only. Not investment advice.
        </p>
      </div>

      <div className="lg:w-1/2 flex items-center justify-center p-6 lg:p-14 relative">
        <div className="w-full max-w-sm animate-fade-in-up">
          <div className="lg:hidden flex items-center gap-2 mb-8">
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
                  onChange={(event) => setEmail(event.target.value)}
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
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-11 pr-12 py-3 glass rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/40 transition-all duration-200"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 rounded-lg transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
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
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:-translate-y-0.5"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signup' ? 'Create account & start trial' : 'Sign in'}
            </button>
          </form>

          <p className="text-sm text-slate-400 mt-7 text-center">
            {mode === 'signup' ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signup' ? 'signin' : 'signup');
                setError(null);
              }}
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
