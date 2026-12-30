import { useEffect, useState, type ReactNode } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { Banknote, Check, Clock, Gift, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { getPrices, grantBatches, isPending, isVested, loadRsus, RSU_KEY, rsuHistory, sellRsus, undoSales, stockMoney, vestPriceOf, type Grant, type Price, type Rsu } from '../../lib/financeStock';
import { priceString, useDayPrice } from './dayPrice';
import { SellForm } from './StockScreen';
import { BigInput, Chips, label } from './formParts';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
// the only company that gives RSUs; priced in USD
const COMPANY = { market: 'nyse', symbol: 'SE' } as const;
const today = () => dateValue(new Date().toISOString());
const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function RsuForm({ rsu, onSave, onClose }: { rsu: Rsu; onSave: (r: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const stock = rsu; // an entry saved before keeps its stock
  const [text, setText] = useSaved(`${FIELD}text`, String(rsu.shares));
  const [date, setDate] = useSaved(`${FIELD}date`, rsu.date);
  const [tried, setTried] = useState(false);
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, rsu.price === undefined ? null : String(rsu.price)); // null: show the suggestion
  const region = stock.market === 'hose' ? 'vn' : 'sg';
  const dayPrice = useDayPrice(stock.market, stock.symbol, date);
  const priceText = typedPrice ?? priceString(dayPrice, stock.market);
  const price = parseAmount(priceText, region);
  const shares = parseAmount(text, 'sg'); // 'sg' allows a fraction
  // no new future vests; one saved before can keep its date
  const badDate = date > today() && date !== rsu.date;
  const error = !tried ? null : !shares ? 'rsu.needCount' : badDate ? 'stock.badDate' : !price ? 'stock.needPrice' : null;
  const year = new Date().getFullYear();

  function save() {
    setTried(true);
    if (!shares || badDate || !price) return;
    onSave({ id: rsu.id, market: stock.market, symbol: stock.symbol, shares, date, price: typedPrice === null ? undefined : price });
  }

  return (
    <FullPageForm title={t('rsu.edit')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <BigInput title={t('rsu.count')} inputMode="decimal" value={text} onChange={e => setText(e.target.value)} />
        <p className="text-center text-xs text-textMuted">{t('rsu.hint')}</p>
        <div>
          <span className={label}>{t('rsu.vestDate')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${year - 10}-01-01`} max={rsu.date > today() ? rsu.date : today()} />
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

function GrantForm({ grant, onSave, onClose }: { grant?: Grant; onSave: (batches: Rsu[]) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, grant ? String(grant.shares) : '');
  const [date, setDate] = useSaved(`${FIELD}date`, grant?.date ?? today);
  const [years, setYears] = useSaved(`${FIELD}years`, grant?.years ?? 4);
  const [every, setEvery] = useSaved(`${FIELD}every`, grant?.every ?? 3);
  const [tried, setTried] = useState(false);
  const shares = parseAmount(text, 'sg');
  const badShares = !shares || !Number.isInteger(shares);
  const badDate = date > today();
  const error = !tried ? null : badShares ? 'rsu.needWhole' : badDate ? 'stock.badDate' : null;
  const title = t(grant ? 'rsu.editGrant' : 'rsu.add');

  function save() {
    setTried(true);
    if (badShares || badDate) return;
    onSave(grantBatches({ id: grant?.id ?? crypto.randomUUID(), date, shares, years, every }, COMPANY.market, COMPANY.symbol));
  }

  return (
    <FullPageForm title={title} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{grant ? t('eat.save') : title}</button>}>
      <div className="space-y-3">
        <BigInput title={t('rsu.count')} inputMode="numeric" value={text} onChange={e => setText(e.target.value)} />
        <p className="text-center text-xs text-textMuted">{t('rsu.grantHint')}</p>
        <div>
          <span className={label}>{t('rsu.grantDate')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${new Date().getFullYear() - 10}-01-01`} max={today()} />
        </div>
        <Chips title={t('rsu.years')} cols="grid-cols-4" value={years} onChange={setYears} options={[1, 2, 3, 4].map(n => [n, t('rsu.nYears', { n })])} />
        <Chips title={t('rsu.every')} cols="grid-cols-4" value={every} onChange={setEvery} options={[1, 3, 6, 12].map(n => [n, t('rsu.nMonths', { n })])} />
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// the real numbers of a grant batch, typed once it has vested
function VestForm({ rsu, onSave, onClose }: { rsu: Rsu; onSave: (r: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, String(rsu.shares));
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, rsu.price === undefined ? null : String(rsu.price));
  const [tried, setTried] = useState(false);
  const dayPrice = useDayPrice(rsu.market, rsu.symbol, rsu.date);
  const priceText = typedPrice ?? priceString(dayPrice, rsu.market);
  const price = parseAmount(priceText, 'sg');
  const shares = parseAmount(text, 'sg');
  const error = !tried ? null : !shares ? 'rsu.needCount' : !price ? 'stock.needPrice' : null;

  function save() {
    setTried(true);
    if (shares && price) onSave({ ...rsu, shares, price });
  }

  return (
    <FullPageForm title={t('rsu.vest')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <BigInput title={t('rsu.count')} inputMode="decimal" value={text} onChange={e => setText(e.target.value)} />
        <p className="text-center text-xs text-textMuted">{t('rsu.hint')}</p>
        <label className="block">
          <span className={label}>{t('rsu.vestPrice')} (USD)</span>
          <input inputMode="decimal" value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}


const line = (name: string, text: string) => (
  <div className="flex justify-between gap-2 text-xs">
    <span className="text-textMuted">{name}</span>
    <span className="font-bold tabular-nums text-app-text">{text}</span>
  </div>
);

function Card({ symbol, children }: { symbol: string; children: ReactNode }) {
  return (
    <div className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <p className="truncate text-sm font-extrabold text-app-text">{symbol}</p>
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

type Row = ReturnType<typeof rsuHistory>[number];
type Status = 'granted' | 'sold' | 'unvested' | 'vested';
const statusOf = ({ granted, sell, rsus }: Row): Status => (granted ? 'granted' : sell ? 'sold' : isVested(rsus[0], today()) ? 'vested' : 'unvested');
const STATUS_TEXT = { unvested: 'rsu.unvested', vested: 'rsu.vested', granted: 'rsu.granted', sold: 'stock.sold' } as const;

// tap a row for its actions. A vest that has parts sold has none: delete the sale first.
// A grant's own row deletes it as a whole (not once a part is sold) and edits it before any batch is confirmed
function History({ rows, prices, onVest, onEditGrant, onEdit, onDelete, onUndo }: { rows: ReturnType<typeof rsuHistory>; prices: Record<string, Price[]>; onVest: (id: string) => void; onEditGrant: (grantId: string) => void; onEdit: (ids: string[]) => void; onDelete: (ids: string[]) => void; onUndo: (ids: string[]) => void }) {
  const { t, lang } = useLang();
  const [openRow, setOpenRow] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short' });
  const action = 'flex items-center gap-1.5 rounded-full border border-peachLight px-3 py-1.5 text-xs font-bold text-app-text active:scale-95 transition-transform';
  // the unvested filter is a to-do list: only batches that can be confirmed now
  const due = rows.filter(r => statusOf(r) === 'unvested' && r.date <= today() && isPending(r.rsus[0]));
  const shown = filter === 'all' ? rows : filter === 'unvested' ? due : rows.filter(r => statusOf(r) === filter);
  const years = [...new Set(shown.map(r => r.date.slice(0, 4)))]; // rows are newest first

  return (
    <div className="mt-3">
      <h2 className="mb-2 text-sm font-extrabold text-app-text">{t('eat.history')}</h2>
      <Chips title={t('eat.history')} hideTitle cols="grid-flow-col auto-cols-max -mx-4 px-4 overflow-x-auto [scrollbar-width:none] [&>button]:px-4" value={filter} onChange={setFilter} options={[['all', t('rsu.all')], ...(Object.keys(STATUS_TEXT) as Status[]).map(s => [s, s === 'unvested' && due.length ? `${t(STATUS_TEXT[s])} (${due.length})` : t(STATUS_TEXT[s])] as [Status, string])]} />
      {shown.length === 0 && <EmptyState compact Icon={Gift} title={t('rsu.noRecord')} />}
      {years.map(year => (
        <div key={year}>
          <p className="mt-3 mb-1 text-xs font-bold text-textMuted">{year}</p>
          <div className={`bg-surface border border-peachLight rounded-2xl divide-y divide-peachLight ${cardShadow}`}>
            {shown.filter(r => r.date.startsWith(year)).map(row => {
              const { key, date, sell, granted, rsus } = row;
              const { grant } = rsus[0];
              const shares = granted ? grant!.shares : rsus.reduce((n, r) => n + r.shares, 0);
              const ids = rsus.map(r => r.id);
              const sold = sell ? rsus[0].sold : undefined;
              const left = granted ? rsus.filter(isPending) : []; // batches of this grant still to confirm
              const pending = !granted && !sell && isPending(rsus[0]); // a grant batch to confirm
              const status = statusOf(row);
              const unvested = status === 'unvested';
              const due = pending && date <= today();
              const list = prices[rsus[0].id];
              // not vested yet: today's price, only as an estimate
              const price = sold?.price ?? (list && (unvested ? rsus[0].price ?? list[list.length - 1].price : vestPriceOf(rsus[0], list)));
              // a batch to confirm has its button instead of actions
              const locked = !sell && !granted && (pending || rsus.some(r => r.sold));
              const about = (unvested && !rsus[0].price) || granted ? '~' : '';
              // a grant row shows what is still to come, at today's price
              const value = granted ? (left.length && list ? left.reduce((n, r) => n + r.shares, 0) * list[list.length - 1].price : 0) : price ? shares * price : 0;
              const open = openRow === key;
              // one icon and color per status
              const [Icon, tone] = granted ? [Gift, 'bg-peachDark/15 text-peachDark']
                : sell ? [Banknote, 'bg-textMuted/20 text-app-text']
                : unvested ? [Clock, 'border border-textMuted/40 text-textMuted']
                : [Check, 'bg-peachDark text-pageBottom'];
              return (
                <div key={key} className="px-3">
                  <div className="flex items-center gap-2">
                  <button disabled={locked} aria-expanded={locked ? undefined : open} onClick={() => setOpenRow(open ? '' : key)} className="flex-1 min-w-0 flex items-center gap-2.5 py-2 text-left">
                    <span className={`size-7 shrink-0 rounded-full flex items-center justify-center ${tone}`}>
                      <Icon size={14} strokeWidth={2.4} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold text-app-text">{t(STATUS_TEXT[status])}</span>
                      <span className="block text-xs text-textMuted">{day(date)}{granted ? ` · ${t('rsu.vested')} ${shareCount(grant!.shares - left.reduce((n, r) => n + r.shares, 0))}` : !unvested && !!price && ` · ${stockMoney(price, rsus[0].market)}`}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span className={`block text-sm font-extrabold ${sell ? 'text-app-text' : unvested || granted ? 'text-textMuted' : 'text-peachDark'}`}>{sell ? '-' : granted ? '' : '+'}{shareCount(shares)} RSU</span>
                      {!!value && <span className="block text-xs text-textMuted">{about}{stockMoney(value, rsus[0].market)}</span>}
                    </span>
                  </button>
                  {pending && (
                    <button disabled={!due} onClick={() => onVest(rsus[0].id)} className="shrink-0 rounded-full bg-peachDark px-3 py-1.5 text-[11px] font-extrabold text-pageBottom disabled:opacity-40 active:scale-95 transition-transform">{t('rsu.vest')}</button>
                  )}
                  </div>
                  {open && !locked && (
                    <div className="flex flex-wrap justify-end gap-2 pb-2">
                      {!sell && !granted && !grant && (
                        <button onClick={() => onEdit(ids)} className={action}>
                          <Pencil size={14} />
                          {t('rsu.edit')}
                        </button>
                      )}
                      {grant && !sell && !granted && (
                        <button onClick={() => onVest(rsus[0].id)} className={action}>
                          <Pencil size={14} />
                          {t('rsu.edit')}
                        </button>
                      )}
                      {granted && left.length === rsus.length && (
                        <button onClick={() => onEditGrant(grant!.id)} className={action}>
                          <Pencil size={14} />
                          {t('rsu.editGrant')}
                        </button>
                      )}
                      {/* a confirmed batch goes with its grant, from the grant's row */}
                      {(sell || !grant || (granted && !rsus.some(r => r.sold))) && (
                        <button onClick={() => (sell ? onUndo : onDelete)(ids)} className={action}>
                          <Trash2 size={14} />
                          {t(granted ? 'rsu.deleteGrant' : 'eat.delete')}
                        </button>
                      )}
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
  const [form, setForm] = useSavedForm<{ type: 'add' } | { type: 'grant'; grantId: string } | { type: 'vest'; id: string } | { type: 'edit'; ids: string[] } | { type: 'sell'; key: string }>('rsu.form');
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

  // vested shares of one stock are pooled, then the history
  const open = [...rsus].sort((a, b) => a.date.localeCompare(b.date)).filter(r => !r.sold);
  const pools = groupBy(open.filter(r => isVested(r, today())), r => `${r.market}|${r.symbol}`);
  const history = rsuHistory(rsus);
  // the rows of a restored form. An edit of several rows (parts of one vest) shows their sum
  const editing = form?.type === 'edit' ? rsus.filter(r => form.ids.includes(r.id) && !r.sold) : [];
  const vesting = form?.type === 'vest' ? rsus.find(r => r.id === form.id && !r.sold) : undefined;
  const granting = form?.type === 'grant' ? rsus.find(r => r.grant?.id === form.grantId)?.grant : undefined;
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
          {history.length > 0 && <History rows={history} prices={prices} onVest={id => setForm({ type: 'vest', id })} onEditGrant={grantId => setForm({ type: 'grant', grantId })} onEdit={ids => setForm({ type: 'edit', ids })} onDelete={ids => setDeleting({ ids })} onUndo={ids => setDeleting({ ids, undo: true })} />}
        </div>
      </div>
      {deleting && (
        <ConfirmDialog
          onConfirm={() => {
            const { ids, undo } = deleting;
            update(list => (undo ? undoSales(list, ids) : list.filter(x => !ids.includes(x.id))));
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      {form?.type === 'add' && <GrantForm onClose={() => setForm(null)} onSave={batches => update(list => [...list, ...batches])} />}
      {granting && <GrantForm grant={granting} onClose={() => setForm(null)} onSave={batches => update(list => [...list.filter(x => x.grant?.id !== granting.id), ...batches])} />}
      {vesting && <VestForm rsu={vesting} onClose={() => setForm(null)} onSave={r => update(list => list.map(x => (x.id === r.id ? r : x)))} />}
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
            onSave={(part, sold, historyOnly) => update(list => (historyOnly
              ? [...list, { id: crypto.randomUUID(), market: first.market, symbol: first.symbol, shares: historyOnly, date: sold.date, sold, noDeduct: true }]
              : sellRsus(list, first.market, first.symbol, part * ownedAt(sold.date), sold, () => crypto.randomUUID())))}
          />
        );
      })()}
    </>
  );
}
