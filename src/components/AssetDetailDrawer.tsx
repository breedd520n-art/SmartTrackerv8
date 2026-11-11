import { useEffect, useState } from 'react';
import { supabase, type PriceAlert } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { makeDetailedSeries, Sparkline } from '@/components/Sparkline';
import { formatPrice, formatChange } from '@/lib/format';
import {
  X, TrendingUp, TrendingDown, Star, Bell, Plus, Wallet,
  Activity, ArrowUpRight, ArrowDownRight, AlertCircle, Loader2,
} from 'lucide-react';

export type DetailAsset = {
  id: string;
  symbol: string;
  name: string;
  category: string;
  price: number | null;
  change: number;
  icon: React.ReactNode;
  iconBg: string;
  badge: string;
};

export function AssetDetailDrawer({
  asset,
  watched,
  onToggleWatch,
  onClose,
}: {
  asset: DetailAsset;
  watched: boolean;
  onToggleWatch: () => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [tab, setTab] = useState<'chart' | 'trade' | 'alert'>('chart');
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);

  // Trade form
  const [qty, setQty] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [tradeBusy, setTradeBusy] = useState(false);
  const [tradeMsg, setTradeMsg] = useState<string | null>(null);

  // Alert form
  const [alertPrice, setAlertPrice] = useState('');
  const [alertDir, setAlertDir] = useState<'above' | 'below'>('above');
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 20);
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; clearTimeout(t); };
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('price_alerts')
      .select('*')
      .eq('user_id', user.id)
      .eq('asset_id', asset.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setAlerts((data as PriceAlert[]) ?? []));
  }, [user, asset.id]);

  const decimals = asset.category === 'forex' ? 4 : 2;
  const positive = asset.change >= 0;
  const series = makeDetailedSeries(asset.price ?? 100, asset.change, asset.id.length * 7, 60);
  const high = Math.max(...series);
  const low = Math.min(...series);

  function close() {
    setVisible(false);
    setTimeout(onClose, 300);
  }

  async function addHolding() {
    if (!user || !qty || !buyPrice) return;
    setTradeBusy(true);
    setTradeMsg(null);
    const { error } = await supabase
      .from('portfolio_holdings')
      .upsert({
        user_id: user.id,
        asset_id: asset.id,
        asset_symbol: asset.symbol,
        asset_category: asset.category,
        quantity: parseFloat(qty),
        avg_buy_price: parseFloat(buyPrice),
      }, { onConflict: 'user_id,asset_id' });
    setTradeBusy(false);
    if (error) {
      setTradeMsg(`Error: ${error.message}`);
    } else {
      setTradeMsg('Position added to your portfolio.');
      setQty('');
      setBuyPrice('');
    }
    setTimeout(() => setTradeMsg(null), 3000);
  }

  async function createAlert() {
    if (!user || !alertPrice) return;
    setAlertBusy(true);
    setAlertMsg(null);
    const { data, error } = await supabase
      .from('price_alerts')
      .insert({
        user_id: user.id,
        asset_id: asset.id,
        asset_symbol: asset.symbol,
        target_price: parseFloat(alertPrice),
        direction: alertDir,
      })
      .select('*')
      .single();
    setAlertBusy(false);
    if (error) {
      setAlertMsg(`Error: ${error.message}`);
    } else {
      setAlerts((a) => [data as PriceAlert, ...a]);
      setAlertMsg('Alert created — you\'ll be notified when the price is hit.');
      setAlertPrice('');
    }
    setTimeout(() => setAlertMsg(null), 3000);
  }

  async function deleteAlert(id: string) {
    const { error } = await supabase.from('price_alerts').delete().eq('id', id);
    if (!error) setAlerts((a) => a.filter((x) => x.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50">
      <div
        className={`absolute inset-0 bg-black/70 backdrop-blur-md transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}
        onClick={close}
      />
      <div
        className={`absolute bottom-0 inset-x-0 max-h-[90vh] overflow-y-auto glass rounded-t-3xl border-t-2 ${
          visible ? 'translate-y-0' : 'translate-y-full'
        } transition-transform duration-300 ease-out`}
        style={{ borderColor: positive ? 'rgba(16,185,129,0.3)' : 'rgba(244,63,94,0.3)' }}
      >
        <div className="max-w-2xl mx-auto p-5 sm:p-6">
          {/* Handle */}
          <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto mb-5" />

          {/* Header */}
          <div className="flex items-center gap-4 mb-5">
            <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${asset.iconBg} border flex items-center justify-center shrink-0`}>
              {asset.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-100">{asset.symbol}</h2>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${positive ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border border-rose-500/20'}`}>
                  {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {formatChange(asset.change)}
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-0.5">{asset.name} • {asset.badge}</p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-slate-100 tabular-nums">
                {asset.category === 'forex' ? '' : '$'}{formatPrice(asset.price, decimals)}
              </div>
            </div>
          </div>

          {/* Action buttons row */}
          <div className="flex gap-2 mb-5">
            <button
              onClick={onToggleWatch}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 flex items-center justify-center gap-2 ${
                watched
                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                  : 'glass text-slate-400 hover:text-amber-400'
              }`}
            >
              <Star className={`w-4 h-4 ${watched ? 'fill-amber-400' : ''}`} />
              {watched ? 'Watching' : 'Watch'}
            </button>
            <button
              onClick={() => setTab('trade')}
              className="flex-1 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 text-sm font-medium hover:bg-emerald-500/25 transition-all duration-200 flex items-center justify-center gap-2"
            >
              <Wallet className="w-4 h-4" /> Add Position
            </button>
            <button
              onClick={() => setTab('alert')}
              className="flex-1 py-2.5 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/25 text-sm font-medium hover:bg-blue-500/25 transition-all duration-200 flex items-center justify-center gap-2"
            >
              <Bell className="w-4 h-4" /> Set Alert
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 p-1 glass rounded-xl w-fit mb-5">
            {(['chart', 'trade', 'alert'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-lg text-xs font-medium capitalize transition-all duration-200 ${
                  tab === t ? 'bg-gradient-to-r from-emerald-500 to-blue-500 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t === 'trade' ? 'Portfolio' : t === 'alert' ? 'Alerts' : 'Chart'}
              </button>
            ))}
          </div>

          {/* Chart tab */}
          {tab === 'chart' && (
            <div className="space-y-4 animate-fade-in-up">
              <div className="relative rounded-2xl glass p-4">
                <div className="absolute top-3 right-3 flex items-center gap-1 text-xs text-slate-500">
                  <Activity className="w-3 h-3" /> Simulated 24h
                </div>
                <div className="w-full overflow-x-auto">
                  <Sparkline points={series} positive={positive} width={640} height={180} strokeWidth={2.5} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Stat label="24h High" value={`${asset.category === 'forex' ? '' : '$'}${formatPrice(high, decimals)}`} icon={<ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />} />
                <Stat label="24h Low" value={`${asset.category === 'forex' ? '' : '$'}${formatPrice(low, decimals)}`} icon={<ArrowDownRight className="w-3.5 h-3.5 text-rose-400" />} />
                <Stat label="Change" value={formatChange(asset.change)} positive={positive} />
                <Stat label="Category" value={asset.category === 'crypto' ? 'Crypto' : 'Forex'} />
              </div>

              <div className="flex items-center gap-1.5 text-xs text-amber-400/70 px-1">
                <AlertCircle className="w-3.5 h-3.5" />
                Educational simulation — not live trading or financial advice.
              </div>
            </div>
          )}

          {/* Trade / Portfolio tab */}
          {tab === 'trade' && (
            <div className="space-y-4 animate-fade-in-up">
              <div className="glass rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-slate-200">Add to Paper Portfolio</h3>
                </div>
                <p className="text-xs text-slate-500">Track a simulated position. This is paper trading — no real funds are involved.</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Quantity</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      placeholder="0.5"
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Avg. Buy Price</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={buyPrice}
                      onChange={(e) => setBuyPrice(e.target.value)}
                      placeholder={asset.price?.toString() ?? '0'}
                      className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
                    />
                  </div>
                </div>
                <button
                  onClick={addHolding}
                  disabled={tradeBusy || !qty || !buyPrice}
                  className="w-full py-3 bg-gradient-to-r from-emerald-500 to-blue-500 hover:from-emerald-400 hover:to-blue-400 text-white font-semibold rounded-xl text-sm transition-all duration-300 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {tradeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add Position
                </button>
                {tradeMsg && (
                  <div className={`text-xs px-4 py-2.5 rounded-xl animate-fade-in-up ${tradeMsg.startsWith('Error') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
                    {tradeMsg}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Alert tab */}
          {tab === 'alert' && (
            <div className="space-y-4 animate-fade-in-up">
              <div className="glass rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-blue-400" />
                  <h3 className="text-sm font-semibold text-slate-200">Create Price Alert</h3>
                </div>
                <p className="text-xs text-slate-500">Get notified when {asset.symbol} crosses your target price.</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setAlertDir('above')}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-all ${alertDir === 'above' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'border-slate-700/60 text-slate-400'}`}
                  >
                    Above
                  </button>
                  <button
                    onClick={() => setAlertDir('below')}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-all ${alertDir === 'below' ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'border-slate-700/60 text-slate-400'}`}
                  >
                    Below
                  </button>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1.5">Target Price</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={alertPrice}
                    onChange={(e) => setAlertPrice(e.target.value)}
                    placeholder={asset.price?.toString() ?? '0'}
                    className="w-full px-3.5 py-2.5 bg-slate-950/60 border border-slate-700/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
                  />
                </div>
                <button
                  onClick={createAlert}
                  disabled={alertBusy || !alertPrice}
                  className="w-full py-3 bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 font-semibold rounded-xl text-sm transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {alertBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
                  Create Alert
                </button>
                {alertMsg && (
                  <div className={`text-xs px-4 py-2.5 rounded-xl animate-fade-in-up ${alertMsg.startsWith('Error') ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'}`}>
                    {alertMsg}
                  </div>
                )}
              </div>

              {alerts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-400 px-1">Active Alerts</h4>
                  {alerts.map((a) => (
                    <div key={a.id} className="flex items-center gap-3 p-3 rounded-xl glass">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${a.direction === 'above' ? 'bg-emerald-500/15' : 'bg-rose-500/15'}`}>
                        {a.direction === 'above' ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : <ArrowDownRight className="w-4 h-4 text-rose-400" />}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm text-slate-200">
                          {a.direction === 'above' ? 'Above' : 'Below'} <span className="font-semibold tabular-nums">${formatPrice(a.target_price, decimals)}</span>
                        </div>
                        <div className="text-xs text-slate-500">{a.triggered ? 'Triggered' : 'Watching'} • {a.asset_symbol}</div>
                      </div>
                      <button onClick={() => deleteAlert(a.id)} className="text-slate-500 hover:text-rose-400 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Close button */}
          <button
            onClick={close}
            className="mt-6 w-full py-3 glass rounded-xl text-sm font-medium text-slate-400 hover:text-slate-100 transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, icon, positive }: { label: string; value: string; icon?: React.ReactNode; positive?: boolean }) {
  return (
    <div className="glass rounded-xl p-3">
      <div className="text-xs text-slate-500 flex items-center gap-1">{icon}{label}</div>
      <div className={`text-sm font-semibold tabular-nums mt-1 ${positive === true ? 'text-emerald-400' : positive === false ? 'text-rose-400' : 'text-slate-200'}`}>
        {value}
      </div>
    </div>
  );
}
