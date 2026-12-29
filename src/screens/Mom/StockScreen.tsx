import { useEffect, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { Send, Check, ChevronDown, Circle, Plus, Search, Square, Trash2 } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { cardShadow, smallInputCls } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { priceString, useDayPrice } from './dayPrice';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/dadFood';
import { record } from '../../lib/history';
import { BANKS, glowOf } from '../../data/banks';
import { BigInput, Chips, label, Logo, Result } from './formParts';
import { balance, formatMoney, loadAccounts, parseAmount, plain, postDue } from '../../lib/momBank';
import { getPrices, historyOf, loadHoldings, loadLots, searchStocks, sellLot, STOCK_KEY, stockMoney, tradesOf, type Lot, type Market, type Price, type Sold, type StockRow } from '../../lib/momStock';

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

const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function ModeToggle({ mode, onChange, sharesKey = 'stock.byShares' }: { mode: Mode; onChange: (m: Mode) => void; sharesKey?: 'stock.byShares' | 'rsu.byCount' }) {
  const { t } = useLang();
  return <Chips title={t('stock.inputBy')} cols="grid-cols-2" value={mode} onChange={onChange} options={[['shares', t(sharesKey)], ['money', t('stock.byMoney')]]} />;
}

// the accounts money can move through: VN banks for HOSE, Singapore banks for the US markets
const OTHER = 'other'; // sale money kept outside the app: no account gets it

function useAccount(market: Market | undefined, pickOnly = true) {
  const [chosen, setChosen] = useState<string>();
  const [lots] = useState(loadHoldings);
  const region = market === 'hose' ? 'vn' : 'sg';
  const accounts = market ? loadAccounts().flatMap(a => {
    const bank = BANKS.find(b => b.id === a.bankId);
    if (bank?.region !== region) return [];
    const trades = tradesOf(lots, a.id);
    // with the income and interest that came due, also when the Bank page was not opened yet
    return [{ id: a.id, bankId: bank.id, bank, name: a.name || bank.name, left: balance(postDue(a, today(), region, trades), trades) }];
  }) : [];
  // the only one is picked already, when pickOnly
  const account = accounts.find(a => a.id === chosen) ?? (pickOnly && accounts.length === 1 ? accounts[0] : undefined);
  return { region, accounts, account, setChosen, outside: chosen === OTHER } as const;
}

// collapsed to the chosen account; a tap shows them all
function AccountSelect({ region, accounts, account, setChosen, outside, allowOther }: ReturnType<typeof useAccount> & { allowOther?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const row = 'w-full min-h-[60px] flex items-center gap-3 rounded-2xl border-2 bg-surface bg-origin-border px-4 py-2.5 text-left active:scale-[0.98] transition';
  const content = (a: (typeof accounts)[number]) => (
    <>
      <Logo bank={a.bank} />
      <span className="flex-1 min-w-0">
        <span className="block truncate text-sm font-extrabold text-app-text">{a.name}</span>
        <span className="block truncate text-xs text-textMuted">{a.bank.name} · {formatMoney(a.left, region)}</span>
      </span>
    </>
  );
  const other = (
    <>
      <span className="size-10 shrink-0 rounded-full bg-peachLight flex items-center justify-center text-app-text">
        <Send size={18} strokeWidth={2.4} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-extrabold text-app-text">{t('bank.other')}</span>
        <span className="block text-xs text-textMuted">{t('bank.otherHint')}</span>
      </span>
    </>
  );
  return (
    <div role="group" aria-label={t('stock.account')}>
      <span className={label}>{t('stock.account')}</span>
      {accounts.length === 0 && !allowOther ? (
        <span role="alert" className="block text-xs font-bold text-red-500">{t(region === 'vn' ? 'stock.noVnAccount' : 'stock.noSgAccount')}</span>
      ) : (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={account && glowOf(account.bankId)} className={`${row} border-peachLight`}>
            {account ? content(account) : outside ? other : <span className="flex-1 text-sm text-textMuted">{t('stock.pickAccount')}</span>}
            <ChevronDown size={16} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div className="fade-in mt-2 space-y-2">
              {accounts.map(a => (
                <button key={a.id} type="button" aria-pressed={account?.id === a.id} onClick={() => { setChosen(a.id); setOpen(false); }} style={glowOf(a.bankId)} className={`${row} ${account?.id === a.id ? 'border-peachDark' : 'border-peachLight opacity-70'}`}>
                  {content(a)}
                  {account?.id === a.id && <Check size={18} strokeWidth={3} className="shrink-0 text-peachDark" />}
                </button>
              ))}
              {allowOther && (
                <button type="button" aria-pressed={outside} onClick={() => { setChosen(OTHER); setOpen(false); }} className={`${row} ${outside ? 'border-peachDark' : 'border-peachLight opacity-70'}`}>
                  {other}
                  {outside && <Check size={18} strokeWidth={3} className="shrink-0 text-peachDark" />}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// US stocks are priced in USD but paid from a SGD account: the user types what the bank really moved
function SgdInput({ name, value, onChange }: { name: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className={label}>{name} (SGD)</span>
      <input inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
    </label>
  );
}

function BuyForm({ onSave, onClose }: { onSave: (lot: Lot) => void; onClose: () => void }) {
  const { t } = useLang();
  const [pick, setPick] = useState<Pick>();
  const [mode, setMode] = useState<Mode>('shares');
  const [text, setText] = useState(''); // shares or money, by mode
  const [typedPrice, setTypedPrice] = useState<string | null>(null); // null: not touched, show the suggestion
  const [date, setDate] = useState(today);
  const [tried, setTried] = useState(false);
  const region = !pick || pick.market === 'hose' ? 'vn' : 'sg'; // 'sg' is the format with cents
  const currency = region === 'vn' ? 'VND' : 'USD';

  const dayPrice = useDayPrice(pick?.market, pick?.symbol, date);
  const priceText = typedPrice ?? priceString(dayPrice, pick?.market);
  const price = parseAmount(priceText, region);
  const input = parseAmount(text, region);
  const amount = mode === 'money' ? input : input && price ? Math.round(input * price * 100) / 100 : null;
  const bank = useAccount(pick?.market);
  const [sgdText, setSgdText] = useState('');
  const paid = pick?.market === 'hose' ? amount && Math.round(amount) : parseAmount(sgdText, 'sg');
  const short = !!paid && !!bank.account && paid > bank.account.left;
  const error = short ? 'bank.notEnough' // shown right away, not only on save
    : !tried ? null
    : !pick ? 'stock.needStock'
    : !input ? (mode === 'money' ? 'bank.needAmount' : 'stock.needShares')
    : !price ? 'stock.needPrice'
    : !bank.account ? 'stock.needAccount'
    : !paid ? 'stock.needSgd'
    : date > today() ? 'stock.badDate'
    : null;

  function save() {
    setTried(true);
    if (!pick || !amount || !price || !bank.account || !paid || short || date > today()) return;
    // by money with the price untouched: no price saved, so it follows the price API
    const own = mode === 'shares' || typedPrice !== null;
    onSave({ id: crypto.randomUUID(), market: pick.market, symbol: pick.symbol, amount, date, price: own ? price : undefined, accountId: bank.account.id, paid });
  }

  return (
    <FullPageForm title={t('stock.buy')} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('stock.buy')}</button>}>
      <div className="space-y-3">
        <div>
          <span className={label}>{t('stock.stock')}</span>
          <StockSelect value={pick} onChange={p => { setPick(p); setTypedPrice(null); }} />
        </div>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        <ModeToggle mode={mode} onChange={m => { setMode(m); setText(''); }} />
        <BigInput title={mode === 'shares' ? t('stock.shares') : `${t('bank.amount')} (${currency})`} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onChange={e => setText(e.target.value)} />
        <label className="block">
          <span className={label}>{t('stock.price')} ({currency})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        {/* the other side of the sum, so a slip of a zero is easy to see */}
        {pick && amount && price && <Result title={t(mode === 'shares' ? 'stock.total' : 'stock.shares')} value={mode === 'shares' ? stockMoney(amount, pick.market) : shareCount(amount / price)} />}
        {pick && <AccountSelect {...bank} />}
        {pick && pick.market !== 'hose' && <SgdInput name={t('stock.paid')} value={sgdText} onChange={setSgdText} />}
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// an RSU grant is passed as a lot with price 1 and amount = shares
// ownedAt: for pooled RSUs, how many shares can be sold on a date
export function SellForm({ lot, ownedAt, onSave, onClose }: { lot: Lot; ownedAt?: (date: string) => number; onSave: (part: number, sold: Sold) => void; onClose: () => void }) {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>('shares');
  const [typed, setTyped] = useState<string | null>(null); // shares or money; null in shares mode: all of them
  const [typedPrice, setTypedPrice] = useState<string | null>(null);
  const [date, setDate] = useState(today);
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
  const tooMany = !!shares && !!owned && shares > owned + 0.0001;
  const badDate = date < lot.date || date > today();
  const bank = useAccount(lot.market, false); // where the money goes is always the user's choice
  const [sgdText, setSgdText] = useState('');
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
    if (!shares || !owned || !price || tooMany || badDate || (!bank.outside && (!bank.account || !received))) return;
    // within a rounding of everything counts as everything, so no crumb is left open
    onSave(shares >= owned - 0.0001 ? 1 : shares / owned, { date, price, ...(bank.account && { accountId: bank.account.id, received: received || undefined }) });
  }

  return (
    <FullPageForm title={`${t('stock.sell')} ${ownedAt ? 'RSU' : lot.symbol}`} onClose={onClose} footer={<button onClick={save} className={primaryBtn}>{t('stock.sell')}</button>}>
      <div className="space-y-3">
        <div className={`flex items-center gap-3 rounded-2xl border border-peachLight bg-surface px-4 py-3 ${cardShadow}`}>
          <span className="flex-1 min-w-0">
            <span className="block text-lg font-extrabold text-app-text">{lot.symbol}</span>
            <span className="block text-xs text-textMuted">{marketName(lot.market)}</span>
          </span>
          <span className="text-right">
            <span className="block text-xs font-bold text-textMuted">{t('stock.owned')}</span>
            <span className="block text-sm font-extrabold tabular-nums text-app-text">{owned ? shareCount(owned) : ''}</span>
          </span>
        </div>
        <div>
          <span className={label}>{t('eat.date')}</span>
          <DateInput compact value={date} onChange={setDate} />
        </div>
        <ModeToggle mode={mode} sharesKey={ownedAt && 'rsu.byCount'} onChange={m => { setMode(m); setTyped(null); }} />
        <BigInput title={mode === 'shares' ? t(sharesKey) : `${t('bank.amount')} (${currency})`} inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={text} onFocus={e => e.target.select()} onChange={e => setTyped(e.target.value)} />
        <label className="block">
          <span className={label}>{t('stock.price')} ({currency})</span>
          <input inputMode={region === 'vn' ? 'numeric' : 'decimal'} value={priceText} onChange={e => setTypedPrice(e.target.value)} placeholder="0" className={`${smallInputCls} tabular-nums`} />
        </label>
        {shares && price && !tooMany && <Result title={t(mode === 'shares' ? 'stock.total' : sharesKey)} value={mode === 'shares' ? stockMoney(shares * price, lot.market) : shareCount(shares)} />}
        <AccountSelect {...bank} allowOther />
        {lot.market !== 'hose' && !bank.outside && <SgdInput name={t('stock.received')} value={sgdText} onChange={setSgdText} />}
        {error && <p role="alert" className="text-center text-xs font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

interface Trade { date: string; price: number; sell?: boolean }

// price line with a circle on every buy and a square on every sale
function Chart({ prices, marks, avg, up, label: text }: { prices: Price[]; marks: Trade[]; avg: number; up: boolean; label: string }) {
  const values = [...prices.map(p => p.price), ...marks.map(m => m.price), avg];
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const x = (i: number) => 6 + (i / Math.max(1, prices.length - 1)) * 308;
  const y = (v: number) => 8 + (1 - (v - min) / span) * 84;

  return (
    <svg viewBox="0 0 320 100" role="img" aria-label={text} className={`mt-2 w-full ${up ? 'text-peachDark' : 'text-red-500'}`}>
      <line x1="6" x2="314" y1={y(avg)} y2={y(avg)} stroke="currentColor" strokeDasharray="4 4" opacity="0.4" />
      <polyline points={prices.map((p, i) => `${x(i)},${y(p.price)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      {marks.map((m, i) => {
        const cx = x(Math.max(0, prices.findLastIndex(p => p.date <= m.date)));
        return m.sell
          ? <rect key={i} x={cx - 4} y={y(m.price) - 4} width="8" height="8" className="fill-app-text stroke-surface" strokeWidth="1.5" />
          : <circle key={i} cx={cx} cy={y(m.price)} r="4.5" className="fill-surface stroke-app-text" strokeWidth="2" />;
      })}
    </svg>
  );
}

// one stock code: all its buys and sales
function StockCard({ lots, onSell, onDelete }: { lots: Lot[]; onSell: (lot: Lot) => void; onDelete: (ids: string[]) => void }) {
  const { t, lang } = useLang();
  const [prices, setPrices] = useState<Price[]>();
  const [openRow, setOpenRow] = useState(''); // the buy showing its actions
  const { market, symbol } = lots[0];
  const first = lots.map(l => l.date).sort()[0];
  const end = today();
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

  useEffect(() => {
    // at least a month of line, even for a stock bought today
    const monthAgo = format(subDays(parseISO(end), 30), 'yyyy-MM-dd');
    getPrices(market, symbol, first < monthAgo ? first : monthAgo, end).then(setPrices);
  }, [market, symbol, first, end]);

  const h = prices && historyOf(lots, prices);
  const up = !h || h.profit >= 0;
  const money = (n: number) => stockMoney(n, market);
  const stat = (name: string, value: string) => (
    <div>
      <dt className="text-[11px] text-textMuted">{name}</dt>
      <dd className="text-sm font-extrabold tabular-nums text-app-text">{value}</dd>
    </div>
  );
  // written like the money of the market, so 1.119 is never read as one share
  const count = (n: number) => n.toLocaleString(market === 'hose' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 4 });
  // newest first
  const rows = h && [...h.buys].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className={`bg-surface border border-peachLight rounded-2xl px-4 py-3 ${cardShadow}`}>
      <p className="truncate text-sm font-extrabold text-app-text">{symbol}</p>
      {prices && h && rows && (
        <>
          <p className="mt-2 text-[11px] text-textMuted">{t('stock.value')}</p>
          <p className="text-2xl font-extrabold tabular-nums text-app-text">{money(h.held * prices[prices.length - 1].price)}</p>
          <p className={`text-sm font-bold tabular-nums ${up ? 'text-peachDark' : 'text-red-500'}`}>
            {up ? '+' : '-'}{money(Math.abs(h.profit))} ({up ? '+' : ''}{h.percent.toFixed(2)}%)
          </p>
          <Chart
            prices={prices}
            marks={h.marks}
            avg={h.cost / h.held}
            up={up}
            label={`${symbol}: ${t('stock.bought')}, ${t('stock.sold')}`}
          />
          <div className="mt-1 flex justify-center gap-4 text-[11px] font-bold text-textMuted">
            <span className="flex items-center gap-1"><Circle size={9} strokeWidth={3} className="text-app-text" />{t('stock.bought')}</span>
            <span className="flex items-center gap-1"><Square size={9} fill="currentColor" className="text-app-text" />{t('stock.sold')}</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-peachLight/50 px-3 py-2.5">
            {stat(t('stock.shares'), count(h.held))}
            {stat(t('stock.invested'), money(h.cost))}
            {stat(t('stock.avgPrice'), money(h.cost / h.held))}
            {stat(t('stock.nowPrice'), money(prices[prices.length - 1].price))}
          </dl>
          <ul className="mt-2 divide-y divide-peachLight">
            {rows.map(row => (
              <li key={row.ids[0]}>
                <button type="button" aria-expanded={openRow === row.ids[0]} onClick={() => setOpenRow(o => (o === row.ids[0] ? '' : row.ids[0]))} className="flex w-full items-center gap-2.5 py-2 text-left">
                  {/* the same shape as on the chart */}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-peachLight text-app-text">
                    <Circle size={10} strokeWidth={3} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-extrabold text-app-text">{t('stock.bought')} {count(row.shares)}</span>
                    <span className="block text-[11px] tabular-nums text-textMuted">{day(row.date)} · {money(row.price)}</span>
                  </span>
                  <span className="text-xs font-extrabold tabular-nums text-app-text">{money(row.shares * row.price)}</span>
                  <ChevronDown size={14} className={`shrink-0 text-textMuted transition-transform ${openRow === row.ids[0] ? 'rotate-180' : ''}`} />
                </button>
                {openRow === row.ids[0] && (
                  <div className="fade-in flex justify-end gap-2 pb-2">
                    <button onClick={() => onDelete(row.ids)} className="flex h-8 items-center gap-1.5 rounded-full border border-peachLight px-3 text-[11px] font-extrabold text-textMuted active:scale-95 transition-transform">
                      <Trash2 size={13} />
                      {t('eat.delete')}
                    </button>
                    <button onClick={() => onSell(row.open)} className="h-8 rounded-full bg-peachDark px-5 text-[11px] font-extrabold text-pageBottom active:scale-95 transition-transform">
                      {t('stock.sell')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function StockScreen() {
  const { t } = useLang();
  const [lots, setLots] = useState(loadLots);
  const [form, setForm] = useState<'buy' | Lot | null>(null); // a lot: selling it
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [filter, setFilter] = useState<Market | 'all'>('all');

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

  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.momStock')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('stock.subtitle')}</p>
          </div>
          <button onClick={() => setForm('buy')} className={`${primaryBtn} !w-auto shrink-0 px-4`}>
            <Plus size={16} strokeWidth={2.6} />
            {t('mom.add')}
          </button>
        </div>
        {held.length > 0 && (
          <div className="mt-4">
            <Chips<Market | 'all'> title={t('stock.exchange')} hideTitle cols="grid-cols-4" value={shown.length ? filter : 'all'} onChange={setFilter} options={[['all', t('stock.all')], ...held.map((m): [Market, string] => [m.key, m.name])]} />
          </div>
        )}
        {(shown.length ? shown : held).map(m => {
          const group = sorted.filter(g => g[0].market === m.key);
          return (
            <section key={m.key} className="mt-5">
              <h2 className="mb-2 text-xs font-extrabold text-textMuted">{m.name}</h2>
              <div className="flex flex-col gap-2">
                {group.map(g => <StockCard key={g[0].symbol} lots={g} onSell={setForm} onDelete={setDeleteIds} />)}
              </div>
            </section>
          );
        })}
      </div>
      {deleteIds && (
        <ConfirmDialog
          onConfirm={() => { update(list => list.filter(x => !deleteIds.includes(x.id))); setDeleteIds(null); }}
          onCancel={() => setDeleteIds(null)}
        />
      )}
      {form === 'buy' && <BuyForm onClose={() => setForm(null)} onSave={lot => update(list => [...list, lot])} />}
      {form && form !== 'buy' && (
        <SellForm lot={form} onClose={() => setForm(null)} onSave={(part, sold) => { const id = crypto.randomUUID(); update(list => list.flatMap(x => (x.id === form.id ? sellLot(x, part, sold, id) : [x]))); }} />
      )}
    </>
  );
}
