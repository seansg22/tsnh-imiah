import { useEffect, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ArrowRight, Gift, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { Loading } from '../../components/shared/Loading';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { balance, formatMoney, loadAccounts, parseAmount } from '../../lib/financeBank';
import { BANKS } from '../../data/banks';
import { getPrices, grantBatches, isPending, isVested, loadHoldings, loadRsus, RSU_KEY, rsuHistory, sellRsus, undoSales, undoVest, stockMoney, tradesOf, vestPriceOf, type Grant, type Price, type Rsu } from '../../lib/financeStock';
import { priceString, useDayPrice } from './dayPrice';
import { SellForm } from './StockScreen';
import { BigInput, Chips, label, Logo } from './formParts';
import { StickyBar } from './StickyBar';
import { heroCard, heroPill } from './heroStyle';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
// the only company that gives RSUs; priced in USD
const COMPANY = { market: 'nyse', symbol: 'SE' } as const;
const today = () => dateValue(new Date().toISOString());
const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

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

// the real numbers of a grant batch, typed once it has vested. A vested record cannot be edited
function VestForm({ rsu, onSave, onClose }: { rsu: Rsu; onSave: (r: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, rsu.price === undefined ? null : String(rsu.price));
  const [tried, setTried] = useState(false);
  const dayPrice = useDayPrice(rsu.market, rsu.symbol, rsu.date);
  const priceText = typedPrice ?? priceString(dayPrice, rsu.market);
  const price = parseAmount(priceText, 'sg');
  const error = tried && !price ? 'stock.needPrice' : null;

  function save() {
    setTried(true);
    if (price) onSave({ ...rsu, price });
  }

  return (
    <FullPageForm title={t('rsu.vest')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        {/* the count is the grant's: only the price is typed */}
        <p className="pb-5 text-center text-4xl font-extrabold tabular-nums text-app-text">{shareCount(rsu.shares)} RSU</p>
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

// all vested shares of one stock, still held. Nothing vested: the card stays, at 0, priced by `of`
function PoolCard({ of, rsus, prices, onAdd, onSell }: { of: Rsu; rsus: Rsu[]; prices: Record<string, Price[]>; onAdd: () => void; onSell: () => void }) {
  const { t } = useLang();
  const { market, symbol } = of;
  const shares = rsus.reduce((n, r) => n + r.shares, 0);
  const loaded = [of, ...rsus].every(r => prices[r.id]);
  const now = loaded ? prices[of.id][prices[of.id].length - 1].price : 0;
  // profit is measured from each vest day price
  const cost = loaded ? rsus.reduce((n, r) => n + r.shares * vestPriceOf(r, prices[r.id]), 0) : 0;
  const profit = shares * now - cost;
  const up = profit >= 0;
  return (
    <div className={heroCard}>
      <p className="truncate text-sm font-extrabold text-app-text">{symbol}</p>
      {loaded && (
        <>
          <p className="mt-1 text-xs font-extrabold uppercase text-textMuted">{t('rsu.value')}</p>
          <p className="mt-1 text-4xl font-extrabold tabular-nums text-app-text">{stockMoney(shares * now, market)}</p>
          {cost > 0 && (
            <>
              <p className={heroPill(!up)}>
                {up ? '+' : '-'}{stockMoney(Math.abs(profit), market)} ({up ? '+' : ''}{((profit / cost) * 100).toFixed(2)}%)
              </p>
              <p className="mt-1 text-xs text-textMuted">{t('rsu.sinceVest')}</p>
            </>
          )}
        </>
      )}
      <div className="mt-3 space-y-1">
        {line(t('rsu.count'), shareCount(shares))}
        {loaded && line(t('stock.nowPrice'), stockMoney(now, market))}
      </div>
      <div className="mt-3 flex gap-2">
        <button onClick={onAdd} className={primaryBtn}>
          <Plus size={16} strokeWidth={2.6} />
          {t('finance.add')}
        </button>
        <button disabled={!shares} onClick={onSell} className="disabled:opacity-40 w-full h-10 rounded-full border-2 border-peachDark text-peachDark text-xs font-extrabold active:scale-95 transition-transform">
          {t('stock.sell')}
        </button>
      </div>
    </div>
  );
}

// deleting a sale: shows what comes back, and the money taken out of the account it was paid into
function SaleDelete({ sales, onConfirm, onClose }: { sales: Rsu[]; onConfirm: () => void; onClose: () => void }) {
  const { t } = useLang();
  const { sold, market } = sales[0];
  const shares = sales.reduce((n, r) => n + r.shares, 0);
  const returned = sales.reduce((n, r) => (r.noDeduct ? n : n + r.shares), 0);
  const lots = loadHoldings();
  const refunds = loadAccounts().flatMap(a => {
    const bank = BANKS.find(b => b.id === a.bankId);
    const amount = sales.reduce((n, r) => (r.sold?.accountId === a.id ? n + (r.sold.received ?? 0) : n), 0);
    return bank && amount ? [{ id: a.id, bank, name: a.name || bank.name, region: bank.region, amount, now: balance(a, tradesOf(lots, a.id)) }] : [];
  });
  return (
    <FullPageForm title={t('rsu.deleteSale')} onClose={onClose} footer={
      <button onClick={onConfirm} className="w-full h-11 bg-red-500 text-white text-sm font-extrabold flex items-center justify-center gap-2 active:scale-95 transition-transform">
        <Trash2 size={16} strokeWidth={2.4} />
        {t('confirm.delete')}
      </button>
    }>
      <div className="flex flex-col items-center pt-4 text-center">
        <span className="size-20 rounded-full bg-red-500/10 flex items-center justify-center">
          <span className="size-14 rounded-full bg-red-500 text-white flex items-center justify-center shadow-xl shadow-red-500/50">
            <Undo2 size={28} strokeWidth={2.4} />
          </span>
        </span>
        <p className="mt-3 text-4xl font-extrabold tabular-nums text-app-text">{returned > 0 && '+'}{shareCount(returned || shares)} RSU</p>
        <p className="text-sm font-bold text-peachDark">{t(returned > 0 ? 'rsu.sharesBack' : 'rsu.count')}</p>
        {sold && (
          <p className="mt-3 rounded-full border border-peachLight bg-surface px-3 py-1.5 text-xs font-bold tabular-nums text-textMuted">
            {sales[0].symbol} · {t('stock.sold')} {format(parseISO(sold.date), 'dd/MM/yyyy')} · {stockMoney(sold.price, market)}
          </p>
        )}
      </div>
      {refunds.map(r => (
        <div key={r.id} className={`bg-surface border border-peachLight rounded-2xl overflow-hidden ${cardShadow}`}>
          <div className="flex items-center gap-2 px-4 py-3">
            <Logo bank={r.bank} />
            <span className="flex-1 min-w-0 truncate text-sm font-extrabold text-app-text">{r.name}</span>
            <span className="text-right">
              <span className="block text-base font-extrabold tabular-nums text-red-500">-{formatMoney(r.amount, r.region)}</span>
              <span className="block text-xs text-textMuted">{t('rsu.takenBack')}</span>
            </span>
          </div>
          <div className="flex items-center gap-2 border-t border-dashed border-peachLight px-4 py-3 tabular-nums">
            <span className="flex-1 min-w-0">
              <span className="block text-xs text-textMuted">{t('rsu.balanceNow')}</span>
              <span className="block text-sm font-bold text-textMuted">{formatMoney(r.now, r.region)}</span>
            </span>
            <ArrowRight size={16} className="shrink-0 text-textMuted" />
            <span className="flex-1 min-w-0 text-right">
              <span className="block text-xs text-textMuted">{t('rsu.balanceAfter')}</span>
              <span className="block text-base font-extrabold text-app-text">{formatMoney(r.now - r.amount, r.region)}</span>
            </span>
          </div>
        </div>
      ))}
      {refunds.length === 0 && <p className="rounded-2xl border border-dashed border-peachLight px-4 py-3 text-center text-sm text-textMuted">{t('rsu.noRefund')}</p>}
      <p className="text-center text-xs font-bold text-red-500">{t('confirm.deleteHint')}</p>
    </FullPageForm>
  );
}

type Row = ReturnType<typeof rsuHistory>[number];
type Status = 'granted' | 'sold' | 'unvested' | 'vested';
const statusOf = ({ granted, sell, rsus }: Row): Status => (granted ? 'granted' : sell ? 'sold' : isVested(rsus[0], today()) ? 'vested' : 'unvested');
const STATUS_TEXT = { unvested: 'rsu.unvested', vested: 'rsu.vested', granted: 'rsu.granted', sold: 'stock.sold' } as const;

// tap a row for its actions. A vest that has parts sold has none: delete the sale first.
// one color per status, so a row's type shows before reading it
const LOOK = {
  granted: { card: 'bg-chart4/15 border-chart4/40', tile: 'bg-chart4 text-white', text: 'text-chart4', bar: 'bg-chart4' },
  sold: { card: 'bg-chart1/10 border-chart1/40', tile: 'bg-chart1/25 text-chart1', text: 'text-chart1', bar: 'bg-chart1' },
  unvested: { card: 'bg-surface border-textMuted/30', tile: 'bg-textMuted/15 text-app-text', text: 'text-textMuted', bar: 'bg-textMuted/40' },
  vested: { card: 'bg-chart2/10 border-chart2/40', tile: 'bg-chart2/25 text-chart2', text: 'text-chart2', bar: 'bg-chart2' },
} as const;

// A grant's own row edits or deletes it as a whole, only before any batch is confirmed (a sold one always is)
function History({ rows, prices, onVest, onEditGrant, onDelete, onUndo, onUnvest }: { rows: ReturnType<typeof rsuHistory>; prices: Record<string, Price[]>; onVest: (id: string) => void; onEditGrant: (grantId: string) => void; onDelete: (ids: string[]) => void; onUndo: (ids: string[]) => void; onUnvest: (ids: string[]) => void }) {
  const { t, lang } = useLang();
  const [openRow, setOpenRow] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  // the full Vietnamese name ("Tháng 12") does not fit the date tile
  const month = (d: string) => (lang === 'vi' ? `Thg ${Number(d.slice(5, 7))}` : format(parseISO(d), 'MMM'));
  const action = 'flex items-center gap-1.5 rounded-full border border-peachLight px-3 py-1.5 text-xs font-bold text-app-text active:scale-95 transition-transform';
  // the unvested filter is a to-do list: only batches that can be confirmed now
  const due = rows.filter(r => statusOf(r) === 'unvested' && r.date <= today() && isPending(r.rsus[0]));
  const shown = filter === 'all' ? rows : filter === 'unvested' ? due : rows.filter(r => statusOf(r) === filter);
  const years = [...new Set(shown.map(r => r.date.slice(0, 4)))]; // rows are newest first

  return (
    <div className="mt-3">
      <h2 className="mb-2 text-sm font-extrabold text-app-text">{t('eat.history')}</h2>
      <StickyBar>
        <Chips title={t('eat.history')} hideTitle cols="grid-flow-col auto-cols-max -mx-4 px-4 overflow-x-auto [scrollbar-width:none] [&>button]:px-4" value={filter} onChange={setFilter} options={[['all', t('rsu.all')], ...(Object.keys(STATUS_TEXT) as Status[]).map(s => [s, s === 'unvested' && due.length ? `${t(STATUS_TEXT[s])} (${due.length})` : t(STATUS_TEXT[s])] as [Status, string])]} />
      </StickyBar>
      {shown.length === 0 && <EmptyState compact Icon={Gift} title={t('rsu.noRecord')} />}
      {years.map(year => (
        <div key={year}>
          <p className="mt-3 mb-1 text-xs font-bold text-textMuted">{year}</p>
          <div className="flex flex-col gap-2.5">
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
              // no actions: a batch to confirm has its button instead, and a grant is fixed once a batch vested
              const locked = granted ? left.length < rsus.length : !sell && (pending || rsus.some(r => r.sold));
              const about = (unvested && !rsus[0].price) || granted ? '~' : '';
              // a grant row shows what is still to come, at today's price
              const value = granted ? (left.length && list ? left.reduce((n, r) => n + r.shares, 0) * list[list.length - 1].price : 0) : price ? shares * price : 0;
              const open = openRow === key;
              // a sale can take shares from several grants: one link each
              const sources = granted ? [] : [...new Map(rsus.flatMap(r => (r.grant ? [[r.grant.id, r.grant] as const] : []))).values()];
              const { card, tile, text } = LOOK[status];
              return (
                <div key={key} className={`rounded-2xl border px-2.5 ${card}`}>
                  <div className="flex items-center gap-2">
                  <button disabled={locked} aria-expanded={locked ? undefined : open} onClick={() => setOpenRow(open ? '' : key)} className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left">
                    {/* the date is the row's anchor, in its status color; the year is the heading above */}
                    <span className={`size-11 shrink-0 rounded-xl flex flex-col items-center justify-center leading-none ${tile}`}>
                      <span className="text-sm font-extrabold tabular-nums">{date.slice(8)}</span>
                      <span className="mt-0.5 text-[9px] font-bold">{month(date)}</span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm font-extrabold ${text}`}>{t(STATUS_TEXT[status])}</span>
                      {granted && <span className="block text-[11px] text-textMuted">{t('rsu.schedule', { years: grant!.years, months: grant!.every })}</span>}
                      {!granted && !unvested && !!price && <span className="block text-[11px] text-textMuted">{stockMoney(price, rsus[0].market)} / RSU</span>}
                      {sources.map(g => (
                        <span key={g.id} className="block text-[11px] text-textMuted">
                          {t('rsu.fromGrant', { date: format(parseISO(g.date), 'dd/MM/yyyy') })}{sources.length > 1 && ` · ${shareCount(rsus.reduce((n, r) => (r.grant?.id === g.id ? n + r.shares : n), 0))} RSU`}
                        </span>
                      ))}
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block text-sm font-extrabold text-app-text">{sell ? '-' : granted ? '' : '+'}{shareCount(shares)} RSU</span>
                      {!!value && <span className="block text-[11px] text-textMuted">{about}{stockMoney(value, rsus[0].market)}</span>}
                    </span>
                  </button>
                  {/* only once it can be vested: a greyed button on every future batch is noise */}
                  {due && (
                    <button onClick={() => onVest(rsus[0].id)} className="shrink-0 rounded-full bg-peachDark px-3 py-1.5 text-[11px] font-extrabold text-pageBottom active:scale-95 transition-transform">{t('rsu.vest')}</button>
                  )}
                  </div>
                  {/* where the grant's shares are now, in the status colors */}
                  {granted && (() => {
                    const parts = ([['vested', rsus.filter(r => !r.sold && !isPending(r))], ['sold', rsus.filter(r => r.sold)], ['unvested', left]] as const)
                      .map(([s, list]) => ({ s, n: list.reduce((n, r) => n + r.shares, 0) }));
                    return (
                      <div className="pb-2.5">
                        {/* how far the grant has come: the unvested rest is the empty track */}
                        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-textMuted/25">
                          {parts.filter(p => p.s !== 'unvested' && p.n > 0).map(p => <span key={p.s} className={LOOK[p.s].bar} style={{ flexBasis: `${(p.n / shares) * 100}%` }} />)}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-textMuted tabular-nums">
                          {parts.map(p => (
                            <span key={p.s} className="flex items-center gap-1">
                              <span className={`size-1.5 rounded-full ${LOOK[p.s].bar}`} />
                              {t(STATUS_TEXT[p.s])} <b className="font-extrabold text-app-text">{shareCount(p.n)}</b>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  {open && !locked && (
                    <div className="flex flex-wrap justify-end gap-2 pb-2">
                      {grant && !sell && !granted && (
                        <button onClick={() => onUnvest(ids)} className={action}>
                          <Undo2 size={14} />
                          {t('rsu.unvest')}
                        </button>
                      )}
                      {granted && (
                        <button onClick={() => onEditGrant(grant!.id)} className={action}>
                          <Pencil size={14} />
                          {t('rsu.editGrant')}
                        </button>
                      )}
                      {/* a confirmed batch goes with its grant, from the grant's row */}
                      {(sell || !grant || granted) && (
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
  const [form, setForm] = useSavedForm<{ type: 'add' } | { type: 'grant'; grantId: string } | { type: 'vest'; id: string } | { type: 'sell'; key: string }>('rsu.form');
  const [failed, setFailed] = useState(false);
  const [unvesting, setUnvesting] = useState<string[] | null>(null);
  // undo: deleting a sale gives its shares back instead of removing them, and asks on its own full page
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
    })).then(list => { setPrices(Object.fromEntries(list)); setFailed(false); }, () => setFailed(true));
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
          {/* with a card, Add sits on it */}
          {rsus.length === 0 && (
            <button onClick={() => setForm({ type: 'add' })} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
              <Plus size={16} strokeWidth={2.6} />
              {t('finance.add')}
            </button>
          )}
        </div>
        <div className="mt-5 flex flex-col gap-2">
          {failed && <p role="alert" className="text-xs font-bold text-textMuted">{t('stock.noPrices')}</p>}
          {!failed && rsus.length > 0 && Object.keys(prices).length === 0 && <Loading title={t('stock.loading')} />}
          {rsus.length === 0 && <EmptyState Icon={Gift} title={t('rsu.empty')} hint={t('rsu.emptyHint')} />}
          {pools.length === 0 && rsus.length > 0 && <PoolCard of={rsus[0]} rsus={[]} prices={prices} onAdd={() => setForm({ type: 'add' })} onSell={() => {}} />}
          {pools.map(([key, pool]) => <PoolCard key={key} of={pool[0]} rsus={pool} prices={prices} onAdd={() => setForm({ type: 'add' })} onSell={() => setForm({ type: 'sell', key })} />)}
          {history.length > 0 && <History rows={history} prices={prices} onVest={id => setForm({ type: 'vest', id })} onEditGrant={grantId => setForm({ type: 'grant', grantId })} onDelete={ids => setDeleting({ ids })} onUndo={ids => setDeleting({ ids, undo: true })} onUnvest={setUnvesting} />}
        </div>
      </div>
      {unvesting && (
        <ConfirmDialog
          title={t('rsu.unvestTitle')}
          hint={t('rsu.unvestHint')}
          action={t('rsu.unvest')}
          onConfirm={() => { update(list => undoVest(list, unvesting)); setUnvesting(null); }}
          onCancel={() => setUnvesting(null)}
        />
      )}
      {deleting?.undo && (
        <SaleDelete
          sales={rsus.filter(r => deleting.ids.includes(r.id))}
          onConfirm={() => { update(list => undoSales(list, deleting.ids)); setDeleting(null); }}
          onClose={() => setDeleting(null)}
        />
      )}
      {deleting && !deleting.undo && (
        <ConfirmDialog
          onConfirm={() => {
            update(list => list.filter(x => !deleting.ids.includes(x.id)));
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      {form?.type === 'add' && <GrantForm onClose={() => setForm(null)} onSave={batches => update(list => [...list, ...batches])} />}
      {granting && <GrantForm grant={granting} onClose={() => setForm(null)} onSave={batches => update(list => [...list.filter(x => x.grant?.id !== granting.id), ...batches])} />}
      {vesting && <VestForm rsu={vesting} onClose={() => setForm(null)} onSave={r => update(list => list.map(x => (x.id === r.id ? r : x)))} />}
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
