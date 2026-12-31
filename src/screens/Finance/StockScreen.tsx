import { useEffect, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Search, Trash2, TrendingUp } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { EmptyState } from '../../components/shared/EmptyState';
import { Loading } from '../../components/shared/Loading';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { AccountSelect } from './AccountSelect';
import { useAccount } from './useAccount';
import { priceString, useDayPrice } from './dayPrice';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { BalanceChart } from './BalanceChart';
import { useCompany } from './useCompany';
import { BigInput, Chips, label, FormHero, Result } from './formParts';
import { StickyBar } from './StickyBar';
import { heroCard, heroPill } from './heroStyle';
import { useRates } from './useRates';
import { exchange, priceKey, stocksInVnd } from '../../lib/financeOverall';
import { parseAmount, plain } from '../../lib/financeBank';
import { getPrices, historyOf, loadLots, searchStocks, sellLot, STOCK_KEY, stockMoney, type Lot, type Market, type Price, type Sold, type StockRow } from '../../lib/financeStock';

const MARKETS: { key: Market; name: string }[] = [{ key: 'hose', name: 'VN HOSE' }, { key: 'nasdaq', name: 'Nasdaq' }, { key: 'nyse', name: 'NYSE' }];
const marketName = (key: Market) => MARKETS.find(m => m.key === key)?.name;
const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
const today = () => dateValue(new Date().toISOString());

type Stocks = Record<Market, StockRow[]>;
type Mode = 'shares' | 'money';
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
export function StockSelect({ value, onChange }: { value?: Pick; onChange: (p: Pick) => void }) {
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
      <button type="button" aria-expanded={open} onClick={() => { setOpen(o => !o); setQ(''); }} className={`w-full min-h-[60px] flex items-center gap-3 rounded-2xl border border-peachLight bg-surface px-4 py-2.5 text-left active:scale-[0.98] transition ${cardShadow}`}>
        {value ? (
          <span className="flex-1 min-w-0">
            <span className="block text-lg font-extrabold text-app-text">{value.symbol}</span>
            <span className="block truncate text-xs text-textMuted">{[marketName(value.market), value.name !== value.symbol && value.name].filter(Boolean).join(' · ')}</span>
          </span>
        ) : (
          <span className="flex-1 text-sm text-textMuted">{t('stock.pick')}</span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 rounded-lg border border-peachLight bg-cream p-2">
          <div className="relative">
            <Search size={16} strokeWidth={2.4} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t('stock.search')} aria-label={t('stock.search')} className={`${smallInputCls} pl-9`} />
          </div>
          <div className="mt-2 max-h-[45vh] overflow-y-auto">
            {!needle && <EmptyState compact Icon={Search} title={t('stock.typeToSearch')} />}
            {found?.map(([symbol, name, market]) => (
              <button key={`${market}:${symbol}`} type="button" onClick={() => { onChange({ market, symbol, name }); setOpen(false); }} className={`w-full rounded-xl px-2 py-1.5 text-left ${value?.market === market && value.symbol === symbol ? 'bg-peachLight' : ''}`}>
                <span className="flex justify-between gap-2">
                  <span className="text-sm font-bold text-app-text"><Mark text={symbol} q={needle} /></span>
                  <span className="text-[11px] font-bold text-textMuted">{marketName(market)}</span>
                </span>
                <span className="block truncate text-xs text-textMuted"><Mark text={name} q={needle} /></span>
              </button>
            ))}
            {found?.length === 0 && <EmptyState compact Icon={Search} title={t('stock.noMatch')} />}
          </div>
        </div>
      )}
    </div>
  );
}

const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const { t } = useLang();
  return <Chips title={t('stock.inputBy')} cols="grid-cols-2" value={mode} onChange={onChange} options={[['shares', t('stock.byShares')], ['money', t('stock.byMoney')]]} />;
}

// US stocks are priced in USD but paid from a SGD account: the user types what the bank really moved
// usd: the trade's value, shown in SGD as a guide. Not filled in: the bank's rate and fees differ
function SgdInput({ name, value, onChange, usd }: { name: string; value: string; onChange: (v: string) => void; usd?: number }) {
  const rates = useRates();
  return (
    <label className="block">
      <span className={label}>{name} (SGD)</span>
      <input inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
      {!!usd && <span className="mt-1 block text-xs tabular-nums text-textMuted">≈ {exchange(usd, 'usd', 'sgd', rates).toLocaleString('en-US', { maximumFractionDigits: 2 })} SGD</span>}
    </label>
  );
}

function BuyForm({ onSave, onClose }: { onSave: (lot: Lot) => void; onClose: () => void }) {
  const { t } = useLang();
  const [pick, setPick] = useSaved<Pick | undefined>(`${FIELD}pick`, undefined);
  const [mode, setMode] = useSaved<Mode>(`${FIELD}mode`, 'shares');
  const [text, setText] = useSaved(`${FIELD}text`, ''); // shares or money, by mode
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, null); // null: not touched, show the suggestion
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [tried, setTried] = useState(false);
  const region = !pick || pick.market === 'hose' ? 'vn' : 'sg'; // 'sg' is the format with cents
  const currency = region === 'vn' ? 'VND' : 'USD';

  const dayPrice = useDayPrice(pick?.market, pick?.symbol, date);
  const priceText = typedPrice ?? priceString(dayPrice, pick?.market);
  const price = parseAmount(priceText, region);
  const input = parseAmount(text, region);
  const amount = mode === 'money' ? input : input && price ? Math.round(input * price * 100) / 100 : null;
  const bank = useAccount(pick?.market);
  const [sgdText, setSgdText] = useSaved(`${FIELD}sgdText`, '');
  const paid = pick?.market === 'hose' ? amount && Math.round(amount) : parseAmount(sgdText, 'sg');
  const short = !!paid && !!bank.account && paid > bank.account.left;
  const error = short ? 'bank.notEnough' // shown right away, not only on save
    : !tried ? null
    : !pick ? 'stock.needStock'
    : !input ? (mode === 'money' ? 'bank.needAmount' : 'stock.needShares')
    : !price ? 'stock.needPrice'
    : !bank.account && !bank.outside ? 'stock.needAccount'
    : !bank.outside && !paid ? 'stock.needSgd'
    : date > today() ? 'stock.badDate'
    : null;

  function save() {
    setTried(true);
    if (!pick || !amount || !price || (!bank.outside && (!bank.account || !paid)) || short || date > today()) return;
    // by money with the price untouched: no price saved, so it follows the price API
    const own = mode === 'shares' || typedPrice !== null;
    onSave({ id: crypto.randomUUID(), market: pick.market, symbol: pick.symbol, amount, date, price: own ? price : undefined, ...(bank.account && { accountId: bank.account.id, paid: paid || undefined }) });
  }

  return (
    <FullPageForm title={t('stock.buy')} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('stock.buy')}</button>}>
      <div className="space-y-3">
        <div>
          <span className={label}>{t('stock.stock')}</span>
          <StockSelect value={pick} onChange={p => { setPick(p); setTypedPrice(null); }} />
        </div>
        <ModeToggle mode={mode} onChange={m => { setMode(m); setText(''); }} />
        <BigInput title={mode === 'shares' ? t('stock.shares') : `${t('bank.amount')} (${currency})`} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} />
        <label className="block">
          <span className={label}>{t('stock.price')} ({currency})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        {pick && <AccountSelect {...bank} allowOther />}
        {pick && pick.market !== 'hose' && !bank.outside && <SgdInput name={t('stock.paid')} value={sgdText} onChange={setSgdText} usd={amount || undefined} />}
        {/* the other side of the sum, so a slip of a zero is easy to see */}
        {pick && amount && price && <Result title={t(mode === 'shares' ? 'stock.total' : 'stock.shares')} value={mode === 'shares' ? stockMoney(amount, pick.market) : shareCount(amount / price)} />}
        {error && <p role="alert" className="text-center text-sm font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// an RSU grant is passed as a lot with price 1 and amount = shares
// ownedAt: for pooled RSUs, how many shares can be sold on a date
export function SellForm({ lot, ownedAt, onSave, onClose }: { lot: Lot; ownedAt?: (date: string) => number; onSave: (part: number, sold: Sold, historyOnly?: number) => void; onClose: () => void }) {
  const { t } = useLang();
  // RSU only: 'no' saves the sale in the history and leaves the shares held
  const [deduct, setDeduct] = useSaved<'yes' | 'no'>(`${FIELD}deduct`, 'yes');
  const keep = deduct === 'no';
  const [picked, setMode] = useSaved<Mode>(`${FIELD}mode`, 'shares');
  const mode = ownedAt ? 'shares' : picked; // RSUs are sold by number only
  const [typed, setTyped] = useSaved<string | null>(`${FIELD}typed`, null); // shares or money; null in shares mode: all of them
  const [typedPrice, setTypedPrice] = useSaved<string | null>(`${FIELD}typedPrice`, null);
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [tried, setTried] = useState(false);
  const sharesKey = ownedAt ? 'rsu.count' : 'stock.shares'; // ownedAt is only given for RSUs
  const region = lot.market === 'hose' ? 'vn' : 'sg';
  const currency = region === 'vn' ? 'VND' : 'USD';

  const buyDayPrice = useDayPrice(lot.market, lot.symbol, lot.date);
  const buyPrice = lot.price ?? buyDayPrice;
  const owned = ownedAt ? ownedAt(date) : buyPrice ? lot.amount / buyPrice : undefined;
  const dayPrice = useDayPrice(lot.market, lot.symbol, date);
  const priceText = typedPrice ?? priceString(dayPrice, lot.market);
  const price = parseAmount(priceText, region);

  const all = mode === 'shares' && typed === null;
  const text = all ? (owned ? String(Math.round(owned * 10_000) / 10_000) : '') : typed ?? '';
  const input = parseAmount(text, region);
  const shares = all ? owned : mode === 'shares' ? input : input && price ? input / price : null;
  const tooMany = !keep && !!shares && !!owned && shares > owned + 0.0001;
  const badDate = (!keep && date < lot.date) || date > today();
  const bank = useAccount(lot.market, false); // where the money goes is always the user's choice
  const [sgdText, setSgdText] = useSaved(`${FIELD}sgdText`, '');
  const received = lot.market === 'hose' ? shares && price && Math.round(shares * price) : parseAmount(sgdText, 'sg');
  const error = tooMany ? 'stock.tooMany' // shown right away, not only on save
    : !tried ? null
    : !shares ? (mode === 'money' ? 'bank.needAmount' : ownedAt ? 'rsu.needCount' : 'stock.needShares')
    : !price ? 'stock.needPrice'
    : badDate ? 'stock.badSellDate'
    : !bank.account && !bank.outside ? 'stock.needAccount'
    : !bank.outside && !received ? 'stock.needSgd'
    : null;

  function save() {
    setTried(true);
    if (!shares || (!keep && !owned) || !price || tooMany || badDate || (!bank.outside && (!bank.account || !received))) return;
    // within a rounding of everything counts as everything, so no crumb is left open
    const sold = { date, price, ...(bank.account && { accountId: bank.account.id, received: received || undefined }) };
    if (keep) onSave(0, sold, shares);
    else onSave(shares >= owned! - 0.0001 ? 1 : shares / owned!, sold);
  }

  return (
    <FullPageForm title={`${t('stock.sell')} ${ownedAt ? 'RSU' : lot.symbol}`} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('stock.sell')}</button>}>
      <div className="space-y-3">
        <FormHero title={lot.symbol} hint={marketName(lot.market)} name={t('stock.owned')} value={owned ? shareCount(owned) : ''} />
        {!ownedAt && <ModeToggle mode={mode} onChange={m => { setMode(m); setTyped(null); }} />}
        <BigInput title={mode === 'shares' ? t(sharesKey) : `${t('bank.amount')} (${currency})`} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onFocus={e => e.target.select()} onChange={e => setTyped(e.target.value)} />
        <label className="block">
          <span className={label}>{t('stock.price')} ({currency})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        {ownedAt && <Chips title={t('rsu.deduct')} cols="grid-cols-2" value={deduct} onChange={setDeduct} options={[['yes', t('bank.yes')], ['no', t('bank.no')]]} />}
        <AccountSelect {...bank} allowOther />
        {lot.market !== 'hose' && !bank.outside && <SgdInput name={t('stock.received')} value={sgdText} onChange={setSgdText} usd={shares && price ? shares * price : undefined} />}
        {shares && price && !tooMany && <Result title={t(mode === 'shares' ? 'stock.total' : sharesKey)} value={mode === 'shares' ? stockMoney(shares * price, lot.market) : shareCount(shares)} />}
        {error && <p role="alert" className="text-center text-sm font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// prices and results of one stock code, for its card and its detail page
function useStock(lots: Lot[]) {
  const [prices, setPrices] = useState<Price[]>();
  const [failed, setFailed] = useState(false);
  const { market, symbol } = lots[0];
  const first = lots.map(l => l.date).sort()[0];
  const end = today();

  useEffect(() => {
    // older days to drag the chart back to. ponytail: 3 years, the API keeps about 4 (same cached call)
    const past = format(subDays(parseISO(end), 3 * 365), 'yyyy-MM-dd');
    getPrices(market, symbol, first < past ? first : past, end).then(setPrices, () => setFailed(true));
  }, [market, symbol, first, end]);

  const h = prices && historyOf(lots, prices);
  const now = prices?.[prices.length - 1].price ?? 0;
  // written like the money of the market, so 1.119 is never read as one share
  const count = (n: number) => n.toLocaleString(market === 'hose' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 4 });
  return { market, symbol, prices, failed, h, now, count, money: (n: number) => stockMoney(n, market) };
}

const signedMoney = (n: number, text: string) => `${n < 0 ? '-' : '+'}${text}`;
const Stat = ({ name, value, className = 'text-app-text' }: { name: string; value: string; className?: string }) => (
  <div>
    <dt className="text-[11px] text-textMuted">{name}</dt>
    <dd className={`text-sm font-extrabold tabular-nums ${className}`}>{value}</dd>
  </div>
);

// one card per stock code; a tap opens its detail page
function StockCard({ lots, onOpen }: { lots: Lot[]; onOpen: () => void }) {
  const { t, lang } = useLang();
  const { symbol, prices, failed, h, now, count, money } = useStock(lots);
  const up = !h || h.profit >= 0;
  const company = useCompany()(symbol, lots[0].market === 'hose');
  const day = (d: string) => parseISO(d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const buys = h ? [...h.buys].sort((a, b) => b.date.localeCompare(a.date)) : [];
  return (
    <button type="button" onClick={onOpen} className={`block w-full bg-surface border border-peachLight rounded-2xl px-4 py-3 text-left ${cardShadow}`}>
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-sm font-extrabold text-app-text">{symbol}</span>
          {company && <span className="block truncate text-[11px] text-textMuted">{company}</span>}
        </span>
        <ChevronRight size={18} aria-hidden className="shrink-0 -mr-1.5 text-textMuted" />
      </span>
      {failed && !prices && <p role="alert" className="mt-1 text-xs font-bold text-textMuted">{t('stock.noPrices')}</p>}
      {prices && h && (
        <>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-x-3">
            <div>
              <p className="text-[11px] text-textMuted">{t('stock.worth').replace('{n}', count(h.held))}</p>
              <p className="text-xl font-extrabold tabular-nums text-app-text">{money(h.held * now)}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-textMuted">{t('stock.nowPrice')}</p>
              <p className="text-xl font-extrabold tabular-nums text-app-text">{money(now)}</p>
            </div>
          </div>
          <p className={`text-sm font-bold tabular-nums ${up ? 'text-peachDark' : 'text-red-500'}`}>
            {signedMoney(h.profit, money(Math.abs(h.profit)))} ({up ? '+' : ''}{h.percent.toFixed(2)}%)
          </p>
          <BalanceChart title={t('stock.history')} points={prices.map(p => ({ date: p.date, value: p.price }))} marks={h.marks} stock format={money} />
          {/* the newest few; all of them are on the detail page */}
          <span className="mt-3 block text-[11px] leading-tight tabular-nums">
            <span className="mb-1 block font-extrabold text-app-text">{t('stock.buys')}</span>
            {buys.slice(0, 3).map(b => {
              const rate = b.amount ? ((b.shares * now - b.amount) / b.amount) * 100 : 0;
              return (
                <span key={b.ids[0]} className="flex items-center justify-between gap-1 py-0.5">
                  <span className="flex-1 text-textMuted">{day(b.date)}</span>
                  <span className="font-extrabold text-app-text">{money(b.amount)}</span>
                  <span className={`flex w-16 items-center justify-end gap-0.5 tabular-nums font-extrabold ${rate < 0 ? 'text-red-500' : 'text-peachDark'}`}>
                    {Math.abs(rate) >= 0.005 && <>
                      {Math.abs(rate).toFixed(2)}%
                      {rate < 0 ? <ArrowDown size={14} strokeWidth={3} className="-translate-y-px" aria-label="-" /> : <ArrowUp size={14} strokeWidth={3} className="-translate-y-px" aria-label="+" />}
                    </>}
                  </span>
                </span>
              );
            })}
            {buys.length > 3 && <span className="block text-center text-textMuted">+{buys.length - 3}</span>}
          </span>
        </>
      )}
    </button>
  );
}

// the whole story of one stock code: totals, then every buy with its own numbers and actions
function StockDetail({ lots, onClose, onSell, onDelete }: { lots: Lot[]; onClose: () => void; onSell: (lot: Lot) => void; onDelete: (ids: string[]) => void }) {
  const { t, lang } = useLang();
  const { symbol, prices, failed, h, now, count, money } = useStock(lots);
  const day = (d: string) => parseISO(d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const percent = (n: number) => `${n < 0 ? '' : '+'}${n.toFixed(2)}%`;
  // newest first
  const rows = h && [...h.buys].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <FullPageForm title={symbol} onClose={onClose}>
      {!prices && (failed ? <p role="alert" className="text-center text-xs font-bold text-textMuted">{t('stock.noPrices')}</p> : <Loading title={t('stock.loading')} />)}
      {prices && h && rows && (
        <div className="fade-in space-y-3">
          <div className={heroCard}>
            <p className="text-xs font-extrabold text-textMuted">{t('stock.worth').replace('{n}', count(h.held))}</p>
            <p className="mt-1 break-words text-4xl font-extrabold tabular-nums text-app-text">{money(h.held * now)}</p>
            <p className={heroPill(h.profit < 0)}>{signedMoney(h.profit, money(Math.abs(h.profit)))} ({percent(h.percent)})</p>
            <BalanceChart title={t('stock.history')} points={prices.map(p => ({ date: p.date, value: p.price }))} marks={h.marks} stock format={money} />
          </div>
          <dl className={`grid grid-cols-2 gap-3 rounded-2xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
            <Stat name={t('stock.shares')} value={count(h.held)} />
            <Stat name={t('stock.invested')} value={money(h.cost)} />
            <Stat name={t('stock.avgPrice')} value={money(h.cost / h.held)} />
            <Stat name={t('stock.nowPrice')} value={money(now)} />
          </dl>
          <h2 className="pt-2 text-sm font-extrabold text-app-text">{t('stock.buys')}</h2>
          {rows.map(row => {
            const value = row.shares * now;
            const profit = value - row.amount;
            const rate = row.amount ? (profit / row.amount) * 100 : 0;
            return (
              <div key={row.ids[0]} className={`rounded-2xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold text-app-text">{day(row.date)}</span>
                    <span className="block text-[11px] text-textMuted">{differenceInCalendarDays(new Date(), parseISO(row.date))} {t('stock.daysHeld')}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums ${profit < 0 ? 'bg-red-500 text-white' : 'bg-peachDark text-pageBottom'}`}>{percent(rate)}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-peachLight/50 px-3 py-2.5">
                  <Stat name={t('stock.shares')} value={count(row.shares)} />
                  <Stat name={t('stock.buyPrice')} value={money(row.price)} />
                  <Stat name={t('stock.invested')} value={money(row.amount)} />
                  <Stat name={t('stock.value')} value={money(value)} />
                  <Stat name={t('trust.profit')} value={signedMoney(profit, money(Math.abs(profit)))} className={profit < 0 ? 'text-red-500' : 'text-peachDark'} />
                </dl>
                <div className="mt-3 flex justify-end gap-2">
                  <button onClick={() => onDelete(row.ids)} className="flex h-8 items-center gap-1.5 rounded-full border border-peachLight px-3 text-[11px] font-extrabold text-textMuted active:scale-95 transition-transform">
                    <Trash2 size={13} />
                    {t('eat.delete')}
                  </button>
                  <button onClick={() => onSell(row.open)} className="h-8 rounded-full bg-peachDark px-5 text-[11px] font-extrabold text-pageBottom active:scale-95 transition-transform">
                    {t('stock.sell')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </FullPageForm>
  );
}

// every stock together in VND, at today's rates
function Summary({ lots }: { lots: Lot[] }) {
  const { t } = useLang();
  const rates = useRates();
  const [data, setData] = useState<{ lots: Lot[]; series: Record<string, Price[]> }>();
  const key = lots.map(l => `${l.id}:${l.amount}:${l.price}:${l.sold?.date}`).join();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const back = (date: string) => format(subDays(parseISO(date), 10), 'yyyy-MM-dd'); // no price on a weekend
    const first = back(lots.map(l => l.date).sort()[0]);
    const codes = new Map(lots.map(l => [priceKey(l), l]));
    Promise.all([...codes].map(async ([code, l]) => [code, await getPrices(l.market, l.symbol, first, today())] as const))
      .then(list => setData({ lots, series: Object.fromEntries(list) }))
      .catch(() => setFailed(true)); // no total: the card of that stock says why
    // `key` is what matters: `lots` is a new array after every sync
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!data) return failed ? null : <Loading title={t('stock.loading')} />;
  const { points, value, cost } = stocksInVnd(data.lots, data.series, rates);
  const profit = value - cost;
  const money = (n: number) => stockMoney(n, 'hose');
  return (
    <div className={`${heroCard} mt-5`}>
      <p className="text-xs font-extrabold uppercase text-textMuted">{t('trust.total')}</p>
      <p className="mt-1 break-words text-4xl font-extrabold tabular-nums text-app-text">{money(value)}</p>
      {cost > 0 && (
        <p className={heroPill(profit < 0)}>
          {profit < 0 ? '-' : '+'}{money(Math.abs(profit))} ({profit < 0 ? '' : '+'}{((profit / cost) * 100).toFixed(2)}%)
        </p>
      )}
      <p className="mt-1 text-[11px] tabular-nums text-textMuted">1 USD = {money(rates.usd)}</p>
      <BalanceChart title={t('trust.value')} points={points} format={money} />
    </div>
  );
}

export function StockScreen() {
  const { t } = useLang();
  const [lots, setLots] = useState(loadLots);
  const [form, setForm] = useSavedForm<string>('stock.form'); // 'buy', or the id of the lot being sold
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [filter, setFilter] = useState<Market | 'all'>('all');
  const [detail, setDetail] = useState(''); // the code whose detail page is open

  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setLots(loadLots());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

  // change the freshly loaded list, so a synced change is never overwritten by stale state
  function update(change: (list: Lot[]) => Lot[]) {
    const before = loadLots();
    const next = change(before);
    try { localStorage.setItem(STOCK_KEY, JSON.stringify(next)); record('stock', before, next); } catch { /* private mode: it just won't persist */ }
    setLots(next);
    setForm(null);
  }

  // one card per stock code still held, newest buy first. A sold out one is not shown.
  const codes = new Map<string, Lot[]>();
  for (const lot of [...lots].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = `${lot.market}:${lot.symbol}`;
    codes.set(key, [...(codes.get(key) ?? []), lot]);
  }
  const sorted = [...codes.values()].filter(g => g.some(l => !l.sold));

  // only exchanges with stocks; back to all when the chosen one gets empty
  const held = MARKETS.filter(m => sorted.some(g => g[0].market === m.key));
  const shown = held.filter(m => m.key === filter);

  const selling = lots.find(l => l.id === form && !l.sold);

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeStock')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('stock.subtitle')}</p>
          </div>
          <button onClick={() => setForm('buy')} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('finance.add')}
          </button>
        </div>
        {sorted.length > 0 && <Summary lots={lots} />}
        {held.length > 0 && (
          <>
          <h2 className="mt-5 mb-2 text-sm font-extrabold text-app-text">{t('stock.holding')}</h2>
          <StickyBar>
            <Chips<Market | 'all'> title={t('stock.exchange')} hideTitle cols="grid-cols-4" value={shown.length ? filter : 'all'} onChange={setFilter} options={[['all', t('stock.all')], ...held.map((m): [Market, string] => [m.key, m.name])]} />
          </StickyBar>
          </>
        )}
        {sorted.length === 0 && <EmptyState Icon={TrendingUp} title={t('stock.empty')} hint={t('stock.emptyHint')} />}
        {(shown.length ? shown : held).map(m => {
          const group = sorted.filter(g => g[0].market === m.key);
          return (
            <section key={m.key} className="mt-5">
              <h2 className="mb-2 text-xs font-extrabold text-textMuted">{m.name}</h2>
              <div className="flex flex-col gap-4">
                {group.map(g => <StockCard key={g[0].symbol} lots={g} onOpen={() => setDetail(`${m.key}:${g[0].symbol}`)} />)}
              </div>
            </section>
          );
        })}
      </div>
      {/* before the sell form, so the form opens on top of it. Closes by itself once all is sold */}
      {sorted.filter(g => `${g[0].market}:${g[0].symbol}` === detail).map(g => (
        <StockDetail key={detail} lots={g} onClose={() => setDetail('')} onSell={l => setForm(l.id)} onDelete={setDeleteIds} />
      ))}
      {deleteIds && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => !deleteIds.includes(x.id))); setDeleteIds(null); }}
          onCancel={() => setDeleteIds(null)}
        />
      )}
      {form === 'buy' && <BuyForm onClose={() => setForm(null)} onSave={lot => update(list => [...list, lot])} />}
      {selling && (
        <SellForm lot={selling} onClose={() => setForm(null)} onSave={(part, sold) => { const id = crypto.randomUUID(); update(list => list.flatMap(x => (x.id === selling.id ? sellLot(x, part, sold, id) : [x]))); }} />
      )}
    </>
  );
}
