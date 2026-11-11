import { useEffect, useState } from 'react';
import type { Signal } from '@/lib/signals';
import { TrendingUp, TrendingDown, X, Zap, Bell, Target, ShieldOff } from 'lucide-react';
import { formatPrice } from '@/lib/format';

export function SignalPopup({ signal, onClose }: { signal: Signal; onClose: () => void }) {
  const [visible, setVisible] = useState(false);
  const isBuy = signal.side === 'BUY';
  const decimals = signal.category === 'forex' ? 4 : 2;

  useEffect(() => {
    const t1 = setTimeout(() => setVisible(true), 50);
    const t2 = setTimeout(() => setVisible(false), 10000);
    const t3 = setTimeout(onClose, 10700);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onClose]);

  return (
    <div
      className={`fixed top-20 right-4 left-4 sm:left-auto sm:w-96 z-50 transition-all duration-500 ${
        visible ? 'translate-y-0 opacity-100' : '-translate-y-6 opacity-0'
      }`}
    >
      <div className={`glass rounded-2xl p-4 shadow-2xl border-2 ${
        isBuy ? 'border-emerald-500/40 shadow-emerald-500/20' : 'border-rose-500/40 shadow-rose-500/20'
      }`}>
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isBuy ? 'bg-emerald-500/20' : 'bg-rose-500/20'
          }`}>
            {isBuy ? <TrendingUp className="w-5 h-5 text-emerald-400" /> : <TrendingDown className="w-5 h-5 text-rose-400" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Bell className="w-3 h-3" /> NEW SIGNAL
              </span>
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                isBuy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
              }`}>
                {signal.side}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-slate-100">{signal.symbol}</span>
              {signal.entry !== null && (
                <span className="text-xs text-slate-400 tabular-nums">
                  @ ${formatPrice(signal.entry, decimals)}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{signal.note}</p>

            {/* TP / SL summary */}
            <div className="flex items-center gap-3 mt-2.5 text-[10px]">
              {signal.takeProfit1 !== null && (
                <span className="flex items-center gap-1 text-emerald-400">
                  <Target className="w-2.5 h-2.5" />
                  TP1 ${formatPrice(signal.takeProfit1, decimals)}
                </span>
              )}
              {signal.stopLoss !== null && (
                <span className="flex items-center gap-1 text-rose-400">
                  <ShieldOff className="w-2.5 h-2.5" />
                  SL ${formatPrice(signal.stopLoss, decimals)}
                </span>
              )}
              {signal.riskRewardRatio !== null && (
                <span className="text-slate-400">R:R 1:{signal.riskRewardRatio}</span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2.5">
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${isBuy ? 'bg-emerald-400' : 'bg-rose-400'}`}
                  style={{ width: `${signal.confidence}%` }}
                />
              </div>
              <span className="text-xs text-slate-400 tabular-nums flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-400" />
                {signal.confidence}% conf.
              </span>
            </div>
          </div>
          <button
            onClick={() => { setVisible(false); setTimeout(onClose, 400); }}
            className="shrink-0 text-slate-500 hover:text-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
