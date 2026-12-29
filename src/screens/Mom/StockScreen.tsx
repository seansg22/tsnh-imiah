import { useEffect, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ChevronDown, Plus, Search, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/dadFood';
import { parseAmount, plain } from '../../lib/momBank';
import { getPrices, loadLots, resultOf, searchStocks, STOCK_KEY, stockMoney, type Lot, type Market, type Price, type StockRow } from '../../lib/momStock';

const MARKETS: { key: Market; name: string }[] = [{ key: 'hose', name: 'VN HOSE' }, { key: 'nasdaq', name: 'Nasdaq' }, { key: 'nyse', name: 'NYSE' }];
const marketName = (key: Market) => MARKETS.find(m => m.key === key)?.name;
const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const label = 'block mb-1 text-sm font-extrabold text-app-text';
const today = () => dateValue(new Date().toISOString());

type Stocks = Record<Market, StockRow[]>;
interface Pick { market: Market; symbol: string; name: string }

// the first match of the search text in the accent color
function Mark({ text, q }: { text: string; q: string }) {
  // q has no accents; a composed (NFC) letter stays one letter without them, so the positions still line up
  const full = text.normalize('NFC');
  const i = plain(full).indexOf(q);
  if (i < 0) return text;
  return <>{full.slice(0, i)}<mark className="bg-transparent text-peachDark underline underline-offset-2">{full.slice(i, i + q.length)}</mark>{full.slice(i + q.length)}</>;
}

// a dropdown with a search box (same look as the bank dropdown)
function StockSelect({ value, onChange }: { value?: Pick; onChange: (p: Pick) => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [stocks, setStocks] = useState<Stocks>();
  const needle = plain(q.trim());
  // nothing until a search, and only the first matches: thousands of rows make scrolling lag
  const found = stocks && needle
    ? searchStocks(MARKETS.flatMap(m => stocks[m.key].map(([symbol, name]): [string, string, Market] => [symbol, name, m.key])), needle)
    : undefined;

  // thousands of symbols: loaded only when the form opens
  useEffect(() => {
    import('../../data/stocks.json').then(m => setStocks(m.default as unknown as Stocks));
  }, []);

  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); setQ(''); }} className="w-full h-9 flex items-center gap-2 rounded-lg border border-peachLight bg-cream px-3 text-left">
        <span className={`flex-1 truncate text-sm ${value ? 'font-semibold text-app-text' : 'text-textMuted'}`}>{value ? `${value.symbol} · ${value.name}` : t('stock.pick')}</span>
        <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 rounded-lg border border-peachLight bg-cream p-2">
          <div className="relative">
            <Search size={16} strokeWidth={2.4} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t('stock.search')} aria-label={t('stock.search')} className={`${smallInputCls} pl-9`} />
          </div>
          <div className="mt-2 max-h-[45vh] overflow-y-auto">
            {!needle && <p className="py-3 text-center text-sm text-textMuted">{t('stock.typeToSearch')}</p>}
            {found?.map(([symbol, name, market]) => (
              <button key={`${market}:${symbol}`} type="button" onClick={() => { onChange({ market, symbol, name }); setOpen(false); }} className={`w-full rounded-xl px-2 py-1.5 text-left ${value?.market === market && value.symbol === symbol ? 'bg-peachLight' : ''}`}>
                <span className="flex justify-between gap-2">
                  <span className="text-sm font-bold text-app-text"><Mark text={symbol} q={needle} /></span>
                  <span className="text-[11px] font-bold text-textMuted">{marketName(market)}</span>
                </span>
                <span className="block truncate text-xs text-textMuted"><Mark text={name} q={needle} /></span>
              </button>
            ))}
            {found?.length === 0 && <p className="py-3 text-center text-sm text-textMuted">{t('stock.noMatch')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function BuyForm({ onSave, onClose }: { onSave: (lot: Lot) => void; onClose: () => void }) {
  const { t } = useLang();
  const [pick, setPick] = useState<Pick>();
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [tried, setTried] = useState(false);
  const region = !pick || pick.market === 'hose' ? 'vn' : 'sg'; // 'sg' is the format with cents
  const amount = parseAmount(text, region);
  const error = !tried ? null : !pick ? 'stock.needStock' : !amount ? 'bank.needAmount' : date > today() ? 'stock.badDate' : null;

  function save() {
    setTried(true);
    if (!pick || !amount || date > today()) return;
    onSave({ id: crypto.randomUUID(), market: pick.market, symbol: pick.symbol, amount, date });
  }

  return (
    <FullPageForm title={t('stock.buy')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className={`bg-surface rounded-3xl p-3 space-y-3 ${cardShadow}`}>
        <div>
          <span className={label}>{t('stock.stock')}</span>
          <StockSelect value={pick} onChange={setPick} />
        </div>
        <label className="block">
          <span className={label}>{t('bank.amount')}{pick && ` (${region === 'vn' ? 'VND' : 'USD'})`}</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
          {/* the parsed number, so a slip of a zero is easy to see */}
          {pick && amount && <span className="block mt-1 text-sm font-bold text-peachDark">{stockMoney(amount, pick.market)}</span>}
        </label>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

function SellForm({ lot, onSave, onClose }: { lot: Lot; onSave: (sold: NonNullable<Lot['sold']>) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [tried, setTried] = useState(false);
  const price = parseAmount(text, lot.market === 'hose' ? 'vn' : 'sg');
  const badDate = date < lot.date || date > today();
  const error = !tried ? null : !price ? 'stock.needPrice' : badDate ? 'stock.badSellDate' : null;

  function save() {
    setTried(true);
    if (price && !badDate) onSave({ date, price });
  }

  return (
    <FullPageForm title={`${t('stock.sell')} ${lot.symbol}`} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className={`bg-surface rounded-3xl p-3 space-y-3 ${cardShadow}`}>
        <label className="block">
          <span className={label}>{t('stock.price')} ({lot.market === 'hose' ? 'VND' : 'USD'})</span>
          <input autoFocus inputMode={lot.market === 'hose' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
          {price && <span className="block mt-1 text-sm font-bold text-peachDark">{stockMoney(price, lot.market)}</span>}
        </label>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// price line; the dot is the buy day, the dashed line is the buy price
function Chart({ prices, buyDate, buyPrice, up }: { prices: Price[]; buyDate: string; buyPrice: number; up: boolean }) {
  const values = [...prices.map(p => p.price), buyPrice];
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const x = (i: number) => 4 + (i / Math.max(1, prices.length - 1)) * 312;
  const y = (v: number) => 4 + (1 - (v - min) / span) * 72;
  const buy = Math.max(0, prices.findLastIndex(p => p.date <= buyDate));

  return (
    <svg viewBox="0 0 320 80" role="img" aria-label="price chart" className={`mt-2 w-full ${up ? 'text-peachDark' : 'text-red-500'}`}>
      <line x1="4" x2="316" y1={y(buyPrice)} y2={y(buyPrice)} stroke="currentColor" strokeDasharray="4 4" opacity="0.4" />
      <polyline points={prices.map((p, i) => `${x(i)},${y(p.price)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(buy)} cy={y(buyPrice)} r="3.5" fill="currentColor" />
    </svg>
  );
}

function LotCard({ lot, onSell, onDelete }: { lot: Lot; onSell: () => void; onDelete: () => void }) {
  const { t, lang } = useLang();
  const [prices, setPrices] = useState<Price[]>();
  const end = lot.sold?.date ?? today();
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

  useEffect(() => {
    // at least a month of line, even for a stock bought today
    const monthAgo = format(subDays(parseISO(end), 30), 'yyyy-MM-dd');
    getPrices(lot.market, lot.symbol, lot.date < monthAgo ? lot.date : monthAgo, end).then(setPrices);
  }, [lot.market, lot.symbol, lot.date, end]);

  const r = prices && resultOf(lot, prices);
  const up = !r || r.profit >= 0;
  const line = (name: string, value: string) => (
    <div className="flex justify-between gap-2 text-xs">
      <span className="text-textMuted">{name}</span>
      <span className="font-bold tabular-nums text-app-text">{value}</span>
    </div>
  );

  return (
    <div className={`bg-surface rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-extrabold text-app-text">{lot.symbol}</p>
          <p className="truncate text-xs text-textMuted">{marketName(lot.market)} · {day(lot.date)}</p>
        </div>
        {lot.sold && <span className="rounded-full bg-peachLight px-2 py-0.5 text-[11px] font-bold text-app-text">{t('stock.sold')}</span>}
        <button onClick={onDelete} aria-label={t('eat.delete')} className="-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition">
          <Trash2 size={16} strokeWidth={2} />
        </button>
      </div>
      {prices && r && (
        <>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-app-text">{stockMoney(r.value, lot.market)}</p>
          <p className={`text-sm font-bold tabular-nums ${up ? 'text-peachDark' : 'text-red-500'}`}>
            {up ? '+' : '-'}{stockMoney(Math.abs(r.profit), lot.market)} ({up ? '+' : ''}{r.percent.toFixed(2)}%)
          </p>
          <Chart prices={prices} buyDate={lot.date} buyPrice={r.buyPrice} up={up} />
          <div className="mt-2 space-y-1">
            {line(t('stock.invested'), stockMoney(lot.amount, lot.market))}
            {line(t('stock.shares'), r.shares.toLocaleString('en-US', { maximumFractionDigits: 4 }))}
            {line(t('stock.buyPrice'), stockMoney(r.buyPrice, lot.market))}
            {line(t(lot.sold ? 'stock.sellPrice' : 'stock.nowPrice'), stockMoney(r.price, lot.market))}
            {lot.sold && line(t('stock.sellDate'), day(lot.sold.date))}
          </div>
        </>
      )}
      {!lot.sold && (
        <button onClick={onSell} className="mt-3 w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold active:scale-95 transition-transform">
          {t('stock.sell')}
        </button>
      )}
    </div>
  );
}

export function StockScreen() {
  const { t } = useLang();
  const [lots, setLots] = useState(loadLots);
  const [form, setForm] = useState<'buy' | Lot | null>(null); // a lot: selling it
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setLots(loadLots());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: Lot[]) => Lot[]) {
    const next = change(loadLots());
    try { localStorage.setItem(STOCK_KEY, JSON.stringify(next)); } catch { /* private mode: it just won't persist */ }
    setLots(next);
    setForm(null);
  }

  // holding first, then sold; newest buy first in each
  const sorted = [...lots].sort((a, b) => Number(!!a.sold) - Number(!!b.sold) || b.date.localeCompare(a.date));

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <h1 className="text-2xl font-extrabold text-app-text">{t('nav.momStock')}</h1>
        <p className="text-sm text-textMuted mt-1">{t('stock.subtitle')}</p>
        <button onClick={() => setForm('buy')} className={`${primaryBtn} mt-3`}>
          <Plus size={16} strokeWidth={2.6} />
          {t('stock.buy')}
        </button>
        <div className="mt-5 flex flex-col gap-2">
          {sorted.map(lot => <LotCard key={lot.id} lot={lot} onSell={() => setForm(lot)} onDelete={() => setDeleteId(lot.id)} />)}
        </div>
      </div>
      {deleteId && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => x.id !== deleteId)); setDeleteId(null); }}
          onCancel={() => setDeleteId(null)}
        />
      )}
      {form === 'buy' && <BuyForm onClose={() => setForm(null)} onSave={lot => update(list => [...list, lot])} />}
      {form && form !== 'buy' && (
        <SellForm lot={form} onClose={() => setForm(null)} onSave={sold => update(list => list.map(x => (x.id === form.id ? { ...x, sold } : x)))} />
      )}
    </>
  );
}
