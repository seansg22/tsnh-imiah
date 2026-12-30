import { useEffect, useState, type ReactNode } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ArrowDownLeft, ArrowUpRight, Gift, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { parseAmount } from '../../lib/financeBank';
import { getPrices, isVested, loadRsus, RSU_KEY, rsuHistory, sellRsus, stockMoney, vestPriceOf, type Price, type Rsu } from '../../lib/financeStock';
import { priceString, useDayPrice } from './dayPrice';
import { SellForm } from './StockScreen';
import { BigInput, label } from './formParts';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
// the only company that gives RSUs; priced in USD
const COMPANY = { market: 'nyse', symbol: 'SE' } as const;
const today = () => dateValue(new Date().toISOString());
const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function RsuForm({ rsu, onSave, onClose }: { rsu?: Rsu; onSave: (r: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const stock = rsu ?? COMPANY; // an entry saved before keeps its stock
  const [text, setText] = useSaved(`${FIELD}text`, rsu ? String(rsu.shares) : '');
  const [date, setDate] = useSaved(`${FIELD}date`, rsu?.date ?? today);
  const [tried, setTried] = useState(false);
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, rsu?.price === undefined ? null : String(rsu.price)); // null: show the suggestion
  const region = stock.market === 'hose' ? 'vn' : 'sg';
  const dayPrice = useDayPrice(stock.market, stock.symbol, date);
  const priceText = typedPrice ?? priceString(dayPrice, stock.market);
  const price = parseAmount(priceText, region);
  const shares = parseAmount(text, 'sg'); // 'sg' allows a fraction
  // no new future vests; one saved before can keep its date
  const badDate = date > today() && date !== rsu?.date;
  const error = !tried ? null : !shares ? 'rsu.needCount' : badDate ? 'stock.badDate' : !price ? 'stock.needPrice' : null;
  const year = new Date().getFullYear();

  function save() {
    setTried(true);
    if (!shares || badDate || !price) return;
    onSave({ id: rsu?.id ?? crypto.randomUUID(), market: stock.market, symbol: stock.symbol, shares, date, price: typedPrice === null ? undefined : price });
  }

  return (
    <FullPageForm title={t(rsu ? 'rsu.edit' : 'rsu.add')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t(rsu ? 'eat.save' : 'rsu.add')}</button>}>
      <div className="space-y-3">
        <BigInput title={t('rsu.count')} inputMode="decimal" value={text} onChange={e => setText(e.target.value)} />
        <p className="text-center text-xs text-textMuted">{t('rsu.hint')}</p>
        <div>
          <span className={label}>{t('rsu.vestDate')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${year - 10}-01-01`} max={rsu && rsu.date > today() ? rsu.date : today()} />
        </div>
        <label className="block">
          <span className={label}>{t('rsu.vestPrice')}{` (${region === 'vn' ? 'VND' : 'USD'})`}</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

const iconBtn = '-m-2 p-2 text-textMuted hover:text-peachDark active:scale-90 transition';

function useDay() {
  const { lang } = useLang();
  return (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

const line = (name: string, text: string) => (
  <div className="flex justify-between gap-2 text-xs">
    <span className="text-textMuted">{name}</span>
    <span className="font-bold tabular-nums text-app-text">{text}</span>
  </div>
);

function Actions({ onEdit, onDelete }: { onEdit?: () => void; onDelete: () => void }) {
  const { t } = useLang();
  return (
    <>
      {onEdit && (
        <button onClick={onEdit} aria-label={t('rsu.edit')} className={iconBtn}>
          <Pencil size={16} strokeWidth={2} />
        </button>
      )}
      <button onClick={onDelete} aria-label={t('eat.delete')} className={iconBtn}>
        <Trash2 size={16} strokeWidth={2} />
      </button>
    </>
  );
}

function Card({ symbol, sub, badge, actions, children }: { symbol: string; sub?: string; badge?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-extrabold text-app-text">{symbol}</p>
          {sub && <p className="truncate text-xs text-textMuted">{sub}</p>}
        </div>
        {badge && <span className="flex items-center gap-1 rounded-full bg-peachLight px-2 py-0.5 text-[11px] font-bold text-app-text">{badge}</span>}
        {actions}
      </div>
      {children}
    </div>
  );
}

// all vested shares of one stock, still held
function PoolCard({ rsus, prices, onAdd, onSell }: { rsus: Rsu[]; prices: Record<string, Price[]>; onAdd: () => void; onSell: () => void }) {
  const { t } = useLang();
  const { market, symbol } = rsus[0];
  const shares = rsus.reduce((n, r) => n + r.shares, 0);
  const loaded = rsus.every(r => prices[r.id]);
  const now = loaded ? prices[rsus[0].id][prices[rsus[0].id].length - 1].price : 0;
  // profit is measured from each vest day price
  const cost = loaded ? rsus.reduce((n, r) => n + r.shares * vestPriceOf(r, prices[r.id]), 0) : 0;
  const profit = shares * now - cost;
  const up = profit >= 0;
  return (
    <Card symbol={symbol}>
      {loaded && (
        <>
          <p className="mt-2 text-xs text-textMuted">{t('rsu.value')}</p>
          <p className="text-2xl font-extrabold tabular-nums text-app-text">{stockMoney(shares * now, market)}</p>
          <p className={`text-sm font-bold tabular-nums ${up ? 'text-peachDark' : 'text-red-500'}`}>
            {up ? '+' : '-'}{stockMoney(Math.abs(profit), market)} ({up ? '+' : ''}{((profit / cost) * 100).toFixed(2)}%)
            <span className="ml-1.5 text-xs font-normal text-textMuted">{t('rsu.sinceVest')}</span>
          </p>
        </>
      )}
      <div className="mt-2 space-y-1">
        {line(t('rsu.count'), shareCount(shares))}
        {loaded && line(t('stock.nowPrice'), stockMoney(now, market))}
      </div>
      <div className="mt-3 flex gap-2">
        <button onClick={onAdd} className={primaryBtn}>
          <Plus size={16} strokeWidth={2.6} />
          {t('finance.add')}
        </button>
        <button onClick={onSell} className="w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold active:scale-95 transition-transform">
          {t('stock.sell')}
        </button>
      </div>
    </Card>
  );
}

function UnvestedCard({ rsu, prices, onEdit, onDelete }: { rsu: Rsu; prices?: Price[]; onEdit: () => void; onDelete: () => void }) {
  const { t } = useLang();
  const day = useDay();
  const now = prices?.[prices.length - 1].price;
  return (
    <Card symbol={rsu.symbol} sub={`${t('rsu.vestDate')} · ${day(rsu.date)}`} badge={<><Lock size={11} />{t('rsu.unvested')}</>} actions={<Actions onEdit={onEdit} onDelete={onDelete} />}>
      {now !== undefined && <p className="mt-2 text-2xl font-extrabold tabular-nums text-textMuted">{stockMoney(rsu.shares * now, rsu.market)}</p>}
      <div className="mt-2 space-y-1">
        {line(t('rsu.count'), shareCount(rsu.shares))}
        {now !== undefined && line(t('stock.nowPrice'), stockMoney(now, rsu.market))}
      </div>
    </Card>
  );
}

// tap a row for its actions. A vest that has parts sold has none: delete the sale first
function History({ rows, prices, onEdit, onDelete, onUndo }: { rows: ReturnType<typeof rsuHistory>; prices: Record<string, Price[]>; onEdit: (ids: string[]) => void; onDelete: (ids: string[]) => void; onUndo: (ids: string[]) => void }) {
  const { t, lang } = useLang();
  const [openRow, setOpenRow] = useState('');
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short' });
  const action = 'flex items-center gap-1.5 rounded-full border border-peachLight px-3 py-1.5 text-xs font-bold text-app-text active:scale-95 transition-transform';
  const years = [...new Set(rows.map(r => r.date.slice(0, 4)))]; // rows are newest first

  return (
    <div className="mt-3">
      <h2 className="text-sm font-extrabold text-app-text">{t('eat.history')}</h2>
      {years.map(year => (
        <div key={year}>
          <p className="mt-3 mb-1 text-xs font-bold text-textMuted">{year}</p>
          <div className={`bg-surface border border-peachLight rounded-2xl divide-y divide-peachLight ${cardShadow}`}>
            {rows.filter(r => r.date.startsWith(year)).map(({ key, date, sell, rsus }) => {
              const shares = rsus.reduce((n, r) => n + r.shares, 0);
              const ids = rsus.map(r => r.id);
              const sold = sell ? rsus[0].sold : undefined;
              const price = sold?.price ?? (prices[rsus[0].id] && vestPriceOf(rsus[0], prices[rsus[0].id]));
              const locked = !sell && rsus.some(r => r.sold);
              const open = openRow === key;
              const Icon = sell ? ArrowUpRight : ArrowDownLeft;
              return (
                <div key={key} className="px-3">
                  <button disabled={locked} aria-expanded={locked ? undefined : open} onClick={() => setOpenRow(open ? '' : key)} className="w-full flex items-center gap-3 py-3 text-left">
                    <span className={`size-9 shrink-0 rounded-full flex items-center justify-center ${sell ? 'bg-textMuted/20 text-app-text' : 'bg-peachDark/15 text-peachDark'}`}>
                      <Icon size={18} strokeWidth={2.4} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold text-app-text">{t(sell ? 'stock.sold' : 'rsu.vested')}</span>
                      <span className="block text-xs text-textMuted">{day(date)}{!!price && ` · ${stockMoney(price, rsus[0].market)}/RSU`}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className={`block text-sm font-extrabold ${sell ? 'text-app-text' : 'text-peachDark'}`}>{sell ? '-' : '+'}{shareCount(shares)} RSU</span>
                      {!!price && <span className="block text-xs text-textMuted">{stockMoney(shares * price, rsus[0].market)}</span>}
                    </span>
                  </button>
                  {open && !locked && (
                    <div className="flex justify-end gap-2 pb-3">
                      {!sell && (
                        <button onClick={() => onEdit(ids)} className={action}>
                          <Pencil size={14} />
                          {t('rsu.edit')}
                        </button>
                      )}
                      <button onClick={() => (sell ? onUndo : onDelete)(ids)} className={action}>
                        <Trash2 size={14} />
                        {t('eat.delete')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const groupBy = (list: Rsu[], key: (r: Rsu) => string) => {
  const groups = new Map<string, Rsu[]>();
  for (const r of list) {
    const group = groups.get(key(r));
    if (group) group.push(r);
    else groups.set(key(r), [r]);
  }
  return [...groups];
};

export function RsuScreen() {
  const { t } = useLang();
  const [rsus, setRsus] = useState(loadRsus);
  const [prices, setPrices] = useState<Record<string, Price[]>>({});
  const [form, setForm] = useSavedForm<{ type: 'add' } | { type: 'edit'; ids: string[] } | { type: 'sell'; key: string }>('rsu.form');
  // undo: deleting a sale gives its shares back instead of removing them
  const [deleting, setDeleting] = useState<{ ids: string[]; undo?: boolean } | null>(null);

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

  // vested shares of one stock are pooled, then the coming vests, then the history
  const open = [...rsus].sort((a, b) => a.date.localeCompare(b.date)).filter(r => !r.sold);
  const pools = groupBy(open.filter(r => isVested(r, today())), r => `${r.market}|${r.symbol}`);
  const coming = open.filter(r => !isVested(r, today()));
  const history = rsuHistory(rsus, today());
  // the rows of a restored form. An edit of several rows (parts of one vest) shows their sum
  const editing = form?.type === 'edit' ? rsus.filter(r => form.ids.includes(r.id) && !r.sold) : [];
  const selling = form?.type === 'sell' ? pools.find(([key]) => key === form.key)?.[1] : undefined;
  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeRsu')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('rsu.subtitle')}</p>
          </div>
          {/* with a vested card, Add sits on it */}
          {pools.length === 0 && (
            <button onClick={() => setForm({ type: 'add' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
              <Plus size={16} strokeWidth={2.6} />
              {t('finance.add')}
            </button>
          )}
        </div>
        <div className="mt-5 flex flex-col gap-2">
          {rsus.length === 0 && <EmptyState Icon={Gift} title={t('rsu.empty')} hint={t('rsu.emptyHint')} />}
          {pools.map(([key, pool]) => <PoolCard key={key} rsus={pool} prices={prices} onAdd={() => setForm({ type: 'add' })} onSell={() => setForm({ type: 'sell', key })} />)}
          {coming.map(r => <UnvestedCard key={r.id} rsu={r} prices={prices[r.id]} onEdit={() => setForm({ type: 'edit', ids: [r.id] })} onDelete={() => setDeleting({ ids: [r.id] })} />)}
          {history.length > 0 && <History rows={history} prices={prices} onEdit={ids => setForm({ type: 'edit', ids })} onDelete={ids => setDeleting({ ids })} onUndo={ids => setDeleting({ ids, undo: true })} />}
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          onConfirm={() => {
            const { ids, undo } = deleting;
            update(list => (undo ? list.map(x => (ids.includes(x.id) ? { ...x, sold: undefined } : x)) : list.filter(x => !ids.includes(x.id))));
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      {form?.type === 'add' && <RsuForm onClose={() => setForm(null)} onSave={r => update(list => [...list, r])} />}
      {form?.type === 'edit' && editing.length > 0 && <RsuForm rsu={{ ...editing[0], shares: editing.reduce((n, r) => n + r.shares, 0) }} onClose={() => setForm(null)} onSave={r => update(list => list.flatMap(x => (x.id === r.id ? [r] : form.ids.includes(x.id) ? [] : [x])))} />}
      {selling && (() => {
        const [first] = selling;
        const ownedAt = (date: string) => selling.reduce((n, r) => (r.date <= date ? n + r.shares : n), 0);
        const total = ownedAt(today());
        return (
          <SellForm
            lot={{ ...first, price: 1, amount: total }}
            ownedAt={ownedAt}
            onClose={() => setForm(null)}
            onSave={(part, sold) => update(list => sellRsus(list, first.market, first.symbol, part * ownedAt(sold.date), sold, () => crypto.randomUUID()))}
          />
        );
      })()}
    </>
  );
}
