import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { AuthScreen } from '@/components/AuthScreen';
import { MarketsDashboard } from '@/components/MarketsDashboard';
import { PremiumHub } from '@/components/PremiumHub';
import { TermsScreen } from '@/components/TermsScreen';
import { AmbientBackground } from '@/components/AmbientBackground';
import { PortfolioView } from '@/components/PortfolioView';
import { TradingTerminal } from '@/components/TradingTerminal';
import { AdRevenueDashboard } from '@/components/AdRevenueDashboard';
import { SignalsDashboard } from '@/components/SignalsDashboard';
import { InstallPrompt } from '@/components/InstallPrompt';
import { CreatorAdminDashboard } from '@/components/CreatorAdminDashboard';
import { MiningDashboard } from '@/components/MiningDashboard';
import { BarChart3, Handshake, FileText, LogOut, Loader2, User, PieChart, Monitor, DollarSign, Radio, Crown, Pickaxe } from 'lucide-react';
import { Logo } from '@/components/Logo';

type View = 'markets' | 'signals' | 'terminal' | 'portfolio' | 'premium' | 'earnings' | 'terms' | 'creator' | 'mining';

function Shell() {
  const { user, loading, signOut } = useAuth();
  const [view, setView] = useState<View>('markets');
  const [profileReady, setProfileReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!user) { setProfileReady(false); return; }
    let active = true;
    (async () => {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id, referred_by_code, is_admin')
        .eq('id', user.id)
        .maybeSingle();
      if (!existing) {
        // Capture referral code from URL if present
        const params = new URLSearchParams(window.location.search);
        const refCode = params.get('ref');

        await supabase.from('profiles').insert({
          id: user.id,
          email: user.email ?? '',
          preferred_payout_method: 'paypal',
          referred_by_code: refCode,
        });
        await supabase.from('subscriptions').insert({
          user_id: user.id,
          status: 'trial',
          trial_end_date: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
          current_streak_months: 1,
        });

        // If referred by someone, create a referral tracking record
        if (refCode) {
          const { data: referrer } = await supabase
            .from('profiles')
            .select('id')
            .eq('referral_code', refCode)
            .maybeSingle();

          if (referrer) {
            await supabase.from('referral_tracking').insert({
              referrer_user_id: referrer.id,
              referral_code: refCode,
              referred_email: user.email ?? null,
              status: 'pending',
              reward_applied: false,
            });
          }
        }
      }
      if (active) {
        setIsAdmin(Boolean(existing?.is_admin));
        setProfileReady(true);
      }
    })();
    return () => { active = false; };
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AmbientBackground />
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!user) return <AuthScreen />;

  if (!profileReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <AmbientBackground />
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-100">
      <AmbientBackground />

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/60 bg-slate-950/70 backdrop-blur-2xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Logo size="sm" />
            <div className="leading-tight">
              <div className="font-bold text-sm shimmer-text">Smart Tracker</div>
              <div className="text-[10px] text-slate-500 hidden sm:block">Accurate Signals. Live Trade.</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-[10px] text-slate-500">Founder</span>
              <span className="text-xs font-medium text-slate-300">Joel Oakley</span>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-800/80 border border-slate-700/60 flex items-center justify-center ring-1 ring-slate-700/40">
              <User className="w-4 h-4 text-slate-400" />
            </div>
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-100 px-3 py-1.5 rounded-lg hover:bg-slate-800/60 transition-colors duration-200"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-28">
        <div key={view} className="animate-fade-in-up">
          {view === 'markets' && <MarketsDashboard />}
          {view === 'signals' && <SignalsDashboard onBack={() => setView('markets')} />}
          {view === 'terminal' && <TradingTerminal onBack={() => setView('markets')} onNavigateHub={() => setView('premium')} />}
          {view === 'portfolio' && <PortfolioView onBack={() => setView('markets')} />}
          {view === 'premium' && <PremiumHub onBack={() => setView('markets')} />}
          {view === 'earnings' && <AdRevenueDashboard onBack={() => setView('markets')} />}
          {view === 'terms' && <TermsScreen onBack={() => setView('markets')} />}
          {view === 'creator' && <CreatorAdminDashboard onBack={() => setView('markets')} />}
          {view === 'mining' && <MiningDashboard onBack={() => setView('markets')} />}
        </div>
      </main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-800/60 bg-slate-950/80 backdrop-blur-2xl">
        <div className={`max-w-5xl mx-auto px-4 grid h-16 ${isAdmin ? 'grid-cols-9' : 'grid-cols-8'}`}>
          <NavButton active={view === 'markets'} onClick={() => setView('markets')} icon={<BarChart3 className="w-5 h-5" />} label="Markets" />
          <NavButton active={view === 'signals'} onClick={() => setView('signals')} icon={<Radio className="w-5 h-5" />} label="Signals" />
          <NavButton active={view === 'terminal'} onClick={() => setView('terminal')} icon={<Monitor className="w-5 h-5" />} label="Terminal" />
          <NavButton active={view === 'portfolio'} onClick={() => setView('portfolio')} icon={<PieChart className="w-5 h-5" />} label="Portfolio" />
          <NavButton active={view === 'earnings'} onClick={() => setView('earnings')} icon={<DollarSign className="w-5 h-5" />} label="Earnings" />
          <NavButton active={view === 'mining'} onClick={() => setView('mining')} icon={<Pickaxe className="w-5 h-5" />} label="Mining" />
          <NavButton active={view === 'premium'} onClick={() => setView('premium')} icon={<Handshake className="w-5 h-5" />} label="Partners" />
          {isAdmin ? (
            <NavButton active={view === 'creator'} onClick={() => setView('creator')} icon={<Crown className="w-5 h-5" />} label="Creator" highlight />
          ) : (
            <NavButton active={view === 'terms'} onClick={() => setView('terms')} icon={<FileText className="w-5 h-5" />} label="Terms" />
          )}
        </div>
      </nav>

      <InstallPrompt />
    </div>
  );
}

function NavButton({ active, onClick, icon, label, highlight }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; highlight?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
        active ? (highlight ? 'text-amber-400' : 'text-emerald-400') : highlight ? 'text-amber-500/70 hover:text-amber-400' : 'text-slate-500 hover:text-slate-300'
      }`}
    >
      {active && (
        <span className={`absolute -top-px w-12 h-0.5 bg-gradient-to-r from-transparent ${highlight ? 'via-amber-400' : 'via-emerald-400'} to-transparent rounded-full`} />
      )}
      {active && <span className={`absolute inset-x-2 -top-2 h-8 ${highlight ? 'bg-amber-500/10' : 'bg-emerald-500/10'} rounded-full blur-md`} />}
      <span className={`transition-transform duration-200 ${active ? 'scale-110' : ''}`}>{icon}</span>
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
