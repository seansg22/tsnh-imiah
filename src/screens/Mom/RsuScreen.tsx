import { useEffect, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/dadFood';
import { record } from '../../lib/history';
import { parseAmount } from '../../lib/momBank';
import { getPrices, isVested, loadRsus, priceOn, resultOf, RSU_KEY, sellRsu, stockMoney, type Market, type Price, type Rsu } from '../../lib/momStock';
import { SellForm, StockSelect } from './StockScreen';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const label = 'block mb-1 text-sm font-extrabold text-app-text';
const today = () => dateValue(new Date().toISOString());
const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function RsuForm({ rsu, onSave, onClose }: { rsu?: Rsu; onSave: (r: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const [pick, setPick] = useState<{ market: Market; symbol: string; name: string } | undefined>(rsu && { market: rsu.market, symbol: rsu.symbol, name: rsu.symbol });
  const [text, setText] = useState(rsu ? String(rsu.shares) : '');
  const [date, setDate] = useState(rsu?.date ?? today);
  const [tried, setTried] = useState(false);
  const shares = parseAmount(text, 'sg'); // 'sg' allows a fraction
  const error = !tried ? null : !pick ? 'stock.needStock' : !shares ? 'stock.needShares' : null;
  const year = new Date().getFullYear();

  function save() {
    setTried(true);
    if (!pick || !shares) return;
    onSave({ id: rsu?.id ?? crypto.randomUUID(), market: pick.market, symbol: pick.symbol, shares, date });
  }

  return (
    <FullPageForm title={t(rsu ? 'rsu.edit' : 'rsu.add')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <div>
          <span className={label}>{t('stock.stock')}</span>
          <StockSelect value={pick} onChange={setPick} />
        </div>
        <label className="block">
          <span className={label}>{t('stock.shares')}</span>
          <input inputMode="decimal" value={text} onChange={e => setText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
          <span className="block mt-1 text-xs text-textMuted">{t('rsu.hint')}</span>
        </label>
        <div>
          <span className={label}>{t('rsu.vestDate')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${year - 10}-01-01`} max={`${year + 10}-12-31`} />
        </div>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

function RsuCard({ rsu, prices, onSell, onEdit, onDelete }: { rsu: Rsu; prices?: Price[]; onSell: () => void; onEdit: () => void; onDelete: () => void }) {
  const { t, lang } = useLang();
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const vested = isVested(rsu, today());
  const vestPrice = prices && vested ? priceOn(prices, rsu.date) : undefined;
  // profit is measured from the vest day price
  const r = prices && vestPrice ? resultOf({ ...rsu, price: vestPrice, amount: rsu.shares * vestPrice }, prices) : undefined;
  const value = r?.value ?? (prices && rsu.shares * prices[prices.length - 1].price);
  const up = !r || r.profit >= 0;
  const line = (name: string, text: string) => (
    <div className="flex justify-between gap-2 text-xs">
      <span className="text-textMuted">{name}</span>
      <span className="font-bold tabular-nums text-app-text">{text}</span>
    </div>
  );

  return (
    <div className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-extrabold text-app-text">{rsu.symbol}</p>
          <p className="truncate text-xs text-textMuted">{t('rsu.vestDate')} · {day(rsu.date)}</p>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-peachLight px-2 py-0.5 text-[11px] font-bold text-app-text">
          {!vested && <Lock size={11} />}
          {t(rsu.sold ? 'stock.sold' : vested ? 'rsu.vested' : 'rsu.unvested')}
        </span>
        {!rsu.sold && (
          <button onClick={onEdit} aria-label={t('rsu.edit')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
            <Pencil size={16} strokeWidth={2} />
          </button>
        )}
        <button onClick={onDelete} aria-label={t('eat.delete')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
          <Trash2 size={16} strokeWidth={2} />
        </button>
      </div>
      {value !== undefined && <p className={`mt-2 text-2xl font-extrabold tabular-nums ${vested ? 'text-app-text' : 'text-textMuted'}`}>{stockMoney(value, rsu.market)}</p>}
      {r && (
        <p className={`text-sm font-bold tabular-nums ${up ? 'text-peachDark' : 'text-red-500'}`}>
          {up ? '+' : '-'}{stockMoney(Math.abs(r.profit), rsu.market)} ({up ? '+' : ''}{r.percent.toFixed(2)}%)
        </p>
      )}
      <div className="mt-2 space-y-1">
        {line(t('stock.shares'), shareCount(rsu.shares))}
        {r && line(t('rsu.vestPrice'), stockMoney(r.buyPrice, rsu.market))}
        {prices && line(t(rsu.sold ? 'stock.sellPrice' : 'stock.nowPrice'), stockMoney(rsu.sold?.price ?? prices[prices.length - 1].price, rsu.market))}
        {rsu.sold && line(t('stock.sellDate'), day(rsu.sold.date))}
      </div>
      {vested && !rsu.sold && (
        <button onClick={onSell} className="mt-3 w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold active:scale-95 transition-transform">
          {t('stock.sell')}
        </button>
      )}
    </div>
  );
}

export function RsuScreen() {
  const { t } = useLang();
  const [rsus, setRsus] = useState(loadRsus);
  const [prices, setPrices] = useState<Record<string, Price[]>>({});
  const [form, setForm] = useState<{ type: 'add' } | { type: 'edit' | 'sell'; rsu: Rsu } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setRsus(loadRsus());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  useEffect(() => {
    Promise.all(rsus.map(async r => {
      const end = r.sold?.date ?? today();
      const monthAgo = format(subDays(parseISO(end), 30), 'yyyy-MM-dd');
      return [r.id, await getPrices(r.market, r.symbol, r.date < monthAgo ? r.date : monthAgo, end)] as const;
    })).then(list => setPrices(Object.fromEntries(list)));
  }, [rsus]);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: Rsu[]) => Rsu[]) {
    const before = loadRsus();
    const next = change(before);
    try { localStorage.setItem(RSU_KEY, JSON.stringify(next)); record('rsu', before, next); } catch { /* private mode: it just won't persist */ }
    setRsus(next);
    setForm(null);
  }

  // held first, the next vest on top; sold last
  const sorted = [...rsus].sort((a, b) => Number(!!a.sold) - Number(!!b.sold) || a.date.localeCompare(b.date));
  // one line per currency: HOSE is in VND, the others in USD
  const totals = (vested: boolean) => (['hose', 'nyse'] as const).flatMap(currency => {
    const held = rsus.filter(r => !r.sold && isVested(r, today()) === vested && (r.market === 'hose') === (currency === 'hose') && prices[r.id]);
    const sum = held.reduce((n, r) => n + r.shares * prices[r.id][prices[r.id].length - 1].price, 0);
    return held.length ? [stockMoney(sum, currency)] : [];
  }).join(' + ') || '-';

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.momRsu')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('rsu.subtitle')}</p>
          </div>
          <button onClick={() => setForm({ type: 'add' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('mom.add')}
          </button>
        </div>
        {rsus.length > 0 && (
          <div className={`mt-3 bg-surface border border-peachLight rounded-2xl px-4 py-3 space-y-1 ${cardShadow}`}>
            {([true, false] as const).map(vested => (
              <div key={String(vested)} className="flex justify-between gap-2 text-sm font-bold">
                <span className="text-textMuted">{t(vested ? 'rsu.vested' : 'rsu.coming')}</span>
                <span className={`tabular-nums ${vested ? 'text-peachDark' : 'text-app-text'}`}>{totals(vested)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-5 flex flex-col gap-2">
          {sorted.map(r => <RsuCard key={r.id} rsu={r} prices={prices[r.id]} onSell={() => setForm({ type: 'sell', rsu: r })} onEdit={() => setForm({ type: 'edit', rsu: r })} onDelete={() => setDeleteId(r.id)} />)}
        </div>
      </div>
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {form?.type === 'add' && <RsuForm onClose={() => setForm(null)} onSave={r => update(list => [...list, r])} />}
      {form?.type === 'edit' && <RsuForm rsu={form.rsu} onClose={() => setForm(null)} onSave={r => update(list => list.map(x => (x.id === r.id ? r : x)))} />}
      {form?.type === 'sell' && (
        <SellForm
          lot={{ ...form.rsu, price: 1, amount: form.rsu.shares }}
          onClose={() => setForm(null)}
          onSave={(part, sold) => { const id = crypto.randomUUID(); update(list => list.flatMap(x => (x.id === form.rsu.id ? sellRsu(x, part, sold, id) : [x]))); }}
        />
      )}
    </>
  );
}
