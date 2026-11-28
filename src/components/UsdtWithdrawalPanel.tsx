import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Withdrawal = {
  id: string;
  amount_usdt: number;
  wallet_address: string;
  network: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  tx_hash: string | null;
  rejection_reason: string | null;
  created_at: string;
};

const bep20Address = /^0x[a-fA-F0-9]{40}$/;

export default function UsdtWithdrawalPanel() {
  const [balance, setBalance] = useState('0');
  const [amount, setAmount] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadWithdrawalData = useCallback(async () => {
    setLoading(true);
    const [{ data: available }, { data: history, error }] = await Promise.all([
      supabase.rpc('get_withdrawable_usdt_balance'),
      supabase.from('usdt_withdrawals').select('id, amount_usdt, wallet_address, network, status, tx_hash, rejection_reason, created_at').order('created_at', { ascending: false }).limit(20),
    ]);
    if (!error) setWithdrawals((history ?? []) as Withdrawal[]);
    if (available !== null && available !== undefined) setBalance(Number(available).toFixed(8));
    setLoading(false);
  }, []);

  useEffect(() => { void loadWithdrawalData(); }, [loadWithdrawalData]);

  async function submitWithdrawal(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const normalizedAmount = Number(amount);
    const normalizedAddress = walletAddress.trim();
    if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
      setMessage({ type: 'error', text: 'Enter a withdrawal amount greater than zero.' });
      return;
    }
    if (!bep20Address.test(normalizedAddress)) {
      setMessage({ type: 'error', text: 'Enter a valid USDT BEP20 wallet address.' });
      return;
    }
    if (normalizedAmount > Number(balance)) {
      setMessage({ type: 'error', text: 'The withdrawal amount exceeds your available USDT earnings.' });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.rpc('request_usdt_withdrawal', {
      p_amount_usdt: normalizedAmount,
      p_wallet_address: normalizedAddress,
    });
    setSubmitting(false);
    if (error) {
      setMessage({ type: 'error', text: error.message.replace(/^.*?: /, '') });
      return;
    }
    setAmount('');
    setMessage({ type: 'success', text: 'Withdrawal request submitted for review.' });
    await loadWithdrawalData();
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 shadow-xl">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-cyan-300">Earnings</p>
          <h2 className="mt-1 text-xl font-semibold text-white">USDT withdrawals</h2>
          <p className="mt-1 text-sm text-slate-400">Withdraw confirmed earnings to a USDT BEP20 wallet.</p>
        </div>
        <Wallet className="h-6 w-6 text-cyan-300" aria-hidden="true" />
      </div>

      <div className="mb-5 rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4">
        <p className="text-xs uppercase tracking-wide text-slate-400">Available to withdraw</p>
        <p className="mt-1 text-2xl font-semibold text-white">{loading ? 'Loading…' : `${balance} USDT`}</p>
      </div>

      <form onSubmit={submitWithdrawal} className="space-y-4">
        <label className="block text-sm text-slate-300">
          USDT BEP20 wallet address
          <input value={walletAddress} onChange={(event) => setWalletAddress(event.target.value)} placeholder="0x…" autoComplete="off" className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-white outline-none ring-cyan-400 focus:ring-2" />
        </label>
        <label className="block text-sm text-slate-300">
          Amount in USDT
          <input value={amount} onChange={(event) => setAmount(event.target.value)} type="number" min="0" step="0.00000001" placeholder="0.00" className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-white outline-none ring-cyan-400 focus:ring-2" />
        </label>
        {message && (
          <div className={`flex items-start gap-2 rounded-lg p-3 text-sm ${message.type === 'success' ? 'bg-emerald-400/10 text-emerald-200' : 'bg-rose-400/10 text-rose-200'}`}>
            {message.type === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <AlertCircle className="mt-0.5 h-4 w-4" />}
            <span>{message.text}</span>
          </div>
        )}
        <button type="submit" disabled={submitting || loading} className="w-full rounded-lg bg-cyan-400 px-4 py-2.5 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50">
          {submitting ? 'Submitting…' : 'Request withdrawal'}
        </button>
      </form>

      <div className="mt-7">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-white"><Clock3 className="h-4 w-4 text-slate-400" /> Recent requests</div>
        {withdrawals.length === 0 ? <p className="text-sm text-slate-500">No withdrawal requests yet.</p> : <div className="space-y-2">{withdrawals.map((withdrawal) => <div key={withdrawal.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.03] p-3 text-sm"><div><p className="font-medium text-white">{Number(withdrawal.amount_usdt).toFixed(8)} USDT</p><p className="text-xs text-slate-500">{new Date(withdrawal.created_at).toLocaleString()}</p></div><span className="rounded-full bg-white/10 px-2.5 py-1 text-xs capitalize text-slate-300">{withdrawal.status}</span></div>)}</div>}
      </div>
    </section>
  );
}
