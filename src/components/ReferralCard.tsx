import { useEffect, useState, useCallback } from 'react';
import { supabase, type ReferralRecord, type AffiliateCommission } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { formatPrice } from '@/lib/format';
import { Gift, Copy, Check, Share2, Users, Award, DollarSign, TrendingUp, Loader2, ExternalLink } from 'lucide-react';

export function ReferralCard() {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [commissions, setCommissions] = useState<AffiliateCommission[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const generateCode = useCallback((email: string, userId: string) => {
    const base = email.split('@')[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    return `ST-${base || 'TRADER'}-${userId.slice(0, 4).toUpperCase()}`;
  }, []);

  const ensureReferralCode = useCallback(async () => {
    if (!user) return;
    setGenerating(true);
    const { data: profile } = await supabase
      .from('profiles')
      .select('referral_code')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.referral_code) {
      setReferralCode(profile.referral_code);
    } else {
      const code = generateCode(user.email ?? '', user.id);
      const { error } = await supabase
        .from('profiles')
        .update({ referral_code: code })
        .eq('id', user.id);
      if (!error) {
        setReferralCode(code);
      } else {
        // Code may already exist (unlikely collision) — try with extra suffix
        const altCode = `${code}-${Math.floor(Math.random() * 90 + 10)}`;
        const { error: err2 } = await supabase
          .from('profiles')
          .update({ referral_code: altCode })
          .eq('id', user.id);
        if (!err2) setReferralCode(altCode);
      }
    }
    setGenerating(false);
  }, [user, generateCode]);

  const loadReferralData = useCallback(async () => {
    if (!user) return;
    const [{ data: refs }, { data: comms }] = await Promise.all([
      supabase.from('referral_tracking').select('*').eq('referrer_user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('affiliate_commissions').select('*').eq('referrer_user_id', user.id).order('created_at', { ascending: false }),
    ]);
    setReferrals((refs as ReferralRecord[]) ?? []);
    setCommissions((comms as AffiliateCommission[]) ?? []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (user) {
      ensureReferralCode();
      loadReferralData();
    }
  }, [user, ensureReferralCode, loadReferralData]);

  const referralLink = typeof window !== 'undefined' && referralCode
    ? `${window.location.origin}/?ref=${referralCode}`
    : '';

  function copyLink() {
    if (!referralLink) return;
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function share() {
    if (typeof navigator !== 'undefined' && navigator.share && referralLink) {
      navigator.share({
        title: 'Smart Tracker — Accurate Signals. Live Trade.',
        text: 'Join me on Smart Tracker and get a 3-day free trial with live market signals and cash-back rewards.',
        url: referralLink,
      }).catch(() => {});
    } else {
      copyLink();
    }
  }

  const convertedCount = referrals.filter((r) => r.status === 'converted').length;
  const pendingCount = referrals.filter((r) => r.status === 'pending').length;
  const totalCommission = commissions.reduce((s, c) => s + Number(c.commission_amount), 0);
  const paidCommission = commissions.filter((c) => c.status === 'paid').reduce((s, c) => s + Number(c.commission_amount), 0);
  const pendingCommission = totalCommission - paidCommission;

  return (
    <div className="relative overflow-hidden rounded-3xl p-6 animate-fade-in-up bg-gradient-to-br from-emerald-600/20 via-teal-600/10 to-blue-600/15 border border-emerald-500/25">
      <div className="absolute -right-10 -top-10 w-40 h-40 bg-emerald-500/15 rounded-full blur-3xl animate-glow-pulse" />

      <div className="relative flex items-start gap-4 flex-wrap">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-blue-500 flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
          <Gift className="w-6 h-6 text-white" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-base font-bold text-slate-100">Refer & Earn</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium">Affiliate Program</span>
          </div>
          <p className="text-sm text-slate-400 mb-4">
            Share your link. Earn a <span className="text-emerald-300 font-medium">20% commission</span> when referrals subscribe, plus <span className="text-emerald-300 font-medium">1 free month</span> for you both when they go Premium.
          </p>

          {/* Referral code display */}
          <div className="flex items-center gap-2 mb-3">
            <div className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-700/60 text-sm font-mono text-emerald-300 truncate flex-1 flex items-center gap-2">
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {referralCode || 'Generating...'}
            </div>
            <button
              onClick={copyLink}
              disabled={!referralCode}
              className="shrink-0 px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 text-sm font-medium hover:bg-emerald-500/25 transition-all duration-200 flex items-center gap-1.5 disabled:opacity-50"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          {/* Referral link */}
          {referralLink && (
            <a
              href={referralLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-slate-500 mb-4 truncate font-mono block hover:text-emerald-400 transition-colors flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              {referralLink}
            </a>
          )}

          {/* Actions */}
          <div className="flex gap-2.5 flex-wrap">
            <button
              onClick={share}
              disabled={!referralCode}
              className="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white text-sm font-semibold transition-all duration-300 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 hover:-translate-y-0.5 disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" /> Share Link
            </button>
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-950/40 border border-slate-700/40">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-semibold text-slate-300">{referrals.length}</span> joined
              </div>
              <div className="w-px h-4 bg-slate-700" />
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-semibold text-slate-300">{convertedCount}</span> converted
              </div>
            </div>
          </div>

          {/* Affiliate commission stats */}
          {!loading && (referrals.length > 0 || commissions.length > 0) && (
            <div className="mt-4 pt-4 border-t border-slate-700/40 grid grid-cols-3 gap-3">
              <div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                  <DollarSign className="w-3 h-3" /> Earned
                </div>
                <div className="text-sm font-bold text-emerald-400 tabular-nums">${formatPrice(totalCommission)}</div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                  <TrendingUp className="w-3 h-3" /> Pending
                </div>
                <div className="text-sm font-bold text-amber-400 tabular-nums">${formatPrice(pendingCommission)}</div>
              </div>
              <div>
                <div className="flex items-center gap-1 text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                  <Check className="w-3 h-3" /> Paid
                </div>
                <div className="text-sm font-bold text-slate-300 tabular-nums">${formatPrice(paidCommission)}</div>
              </div>
            </div>
          )}

          {/* Recent referrals list */}
          {!loading && referrals.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {referrals.slice(0, 3).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-950/30">
                  <span className="text-slate-400 truncate">
                    {r.referred_email ?? 'Anonymous user'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    r.status === 'converted'
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    {r.status}
                  </span>
                </div>
              ))}
              {referrals.length > 3 && (
                <div className="text-[10px] text-slate-600 text-center pt-1">
                  +{referrals.length - 3} more
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
