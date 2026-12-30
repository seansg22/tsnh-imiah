import { Fragment, useEffect, useState } from 'react';
import { BadgeCheck, Banknote, Gift, type LucideIcon } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';
import { DateInput } from '../../components/shared/DateInput';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { parseAmount } from '../../lib/financeBank';
import { exchange } from '../../lib/financeOverall';
import { useRates } from './useRates';
import { isPending, isVested, loadRsus, RSU_KEY, sellRsus, vestRsu, type Market, type Rsu } from '../../lib/financeStock';
import { useDayPrice } from './dayPrice';
import { SellForm } from './StockScreen';
import { BigInput, Chips, FormHero, label } from './formParts';
import { heroCard } from './heroStyle';

const primaryBtn = 'w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 transition-transform';
// the only company that gives RSUs; priced in USD
const COMPANY = { market: 'nyse', symbol: 'SE' } as const;
const today = () => dateValue(new Date().toISOString());
const shareCount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });

function GrantForm({ onSave, onClose }: { onSave: (entry: Rsu) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, '');
  const [date, setDate] = useSaved(`${FIELD}date`, today);
  const [tried, setTried] = useState(false);
  const shares = parseAmount(text, 'sg');
  const badShares = !shares || !Number.isInteger(shares);
  const badDate = date > today();
  const error = !tried ? null : badShares ? 'rsu.needWhole' : badDate ? 'stock.badDate' : null;
  const title = t('rsu.add');

  function save() {
    setTried(true);
    if (badShares || badDate) return;
    const next = { id: crypto.randomUUID(), date, shares };
    onSave({ id: `${next.id}-0`, ...COMPANY, shares, date, grant: next });
  }

  return (
    <FullPageForm title={title} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{title}</button>}>
      <div className="space-y-3">
        <BigInput title={t('rsu.count')} inputMode="numeric" value={text} onChange={e => setText(e.target.value)} />
        <p className="text-center text-sm text-textMuted">{t('rsu.grantHint')}</p>
        <div>
          <span className={label}>{t('rsu.grantDate')}</span>
          <DateInput compact value={date} onChange={setDate} min={`${new Date().getFullYear() - 10}-01-01`} max={today()} />
        </div>
        {error && <p role="alert" className="text-center text-sm font-bold text-red-500">{t(error)}</p>}
      </div>
    </FullPageForm>
  );
}

// vests any number of the unvested shares, today at today's price. A vested record cannot be edited
function VestForm({ pending, onSave, onClose }: { pending: Rsu[]; onSave: (shares: number, date: string, price: number) => void; onClose: () => void }) {
  const { t } = useLang();
  const [text, setText] = useSaved(`${FIELD}text`, '');
  const [tried, setTried] = useState(false);
  const price = useDayPrice(COMPANY.market, COMPANY.symbol, today());
  const shares = parseAmount(text, 'sg');
  const left = pending.reduce((n, r) => n + r.shares, 0);
  const badShares = !shares || !Number.isInteger(shares);
  const tooMany = !!shares && shares > left;
  const error = !tried ? null : badShares ? 'rsu.needWhole' : tooMany ? 'rsu.tooMany' : !price ? 'stock.noPrices' : null;

  function save() {
    setTried(true);
    if (!badShares && !tooMany && price) onSave(shares, today(), price);
  }

  return (
    <FullPageForm title={t('rsu.vest')} onClose={onClose} footer={<button onClick={save} className={`${primaryBtn} !text-sm`}>{t('eat.save')}</button>}>
      <div className="space-y-3">
        <FormHero title={COMPANY.symbol} name={t('rsu.unvested')} value={`${shareCount(left)} RSU`} />
        <BigInput title={t('rsu.count')} inputMode="numeric" value={text} onChange={e => setText(e.target.value)} />
        {error && <p role="alert" className="text-center text-sm font-bold text-red-500">{t(error, { n: shareCount(left) })}</p>}
      </div>
    </FullPageForm>
  );
}


const RING = 2 * Math.PI * 52;

// one stock: the units that can be sold today and the ones still locked, at today's price
function PoolCard({ market, symbol, available, locked, onSell }: { market: Market; symbol: string; available: number; locked: number; onSell: () => void }) {
  const { t } = useLang();
  // only how the card shows the money, so it is not saved
  const [currency, setCurrency] = useState<'usd' | 'sgd'>('usd');
  const price = useDayPrice(market, symbol, today());
  const rates = useRates();
  const total = available + locked;
  const money = (n: number) => {
    if (price === undefined) return n ? '-' : `0.00 ${currency.toUpperCase()}`;
    const amount = exchange(n * price, market === 'hose' ? 'vnd' : 'usd', currency, rates);
    return `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency.toUpperCase()}`;
  };
  return (
    <div className={heroCard}>
      <p className="text-base font-extrabold text-app-text">{t('rsu.youHave', { n: shareCount(available) })}</p>
      <div className="mt-3 ml-auto w-32">
        <Chips title={t('overall.total')} hideTitle cols="grid-cols-2" value={currency} onChange={setCurrency} options={[['usd', 'USD'], ['sgd', 'SGD']]} />
      </div>
      {/* the ring: the part of all units that can be sold today */}
      <div className="relative mx-auto mt-2 size-48">
        <svg viewBox="0 0 120 120" aria-hidden className="size-full -rotate-90">
          <circle cx="60" cy="60" r="52" fill="none" strokeWidth="7" className="stroke-textMuted/30" />
          {available > 0 && <circle cx="60" cy="60" r="52" fill="none" strokeWidth="7" className="stroke-peachDark" strokeDasharray={`${(available / total) * RING} ${RING}`} />}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
          <span className="text-4xl font-extrabold text-app-text">{shareCount(total)}</span>
          <span className="text-xs font-extrabold text-app-text">{money(total)}</span>
          <span className="text-[10px] font-bold uppercase text-textMuted">{t('rsu.portfolio')}</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-left text-sm tabular-nums [&>*]:py-1.5">
        <span />
        <span className="text-right text-xs font-bold text-textMuted">{t('rsu.units')}</span>
        <span className="text-right text-xs font-bold text-textMuted">{t('rsu.estimate')}</span>
        {([['rsu.available', available], ['rsu.locked', locked]] as const).map(([name, n]) => (
          <Fragment key={name}>
            <span className="font-extrabold text-app-text">{t(name)}</span>
            <span className="text-right text-app-text">{shareCount(n)}</span>
            <span className="text-right text-app-text">{money(n)}</span>
          </Fragment>
        ))}
      </div>
      <button disabled={!available} onClick={onSell} className={`${primaryBtn} mt-4 !text-sm disabled:opacity-40`}>{t('stock.sell')}</button>
      <div className="mt-4 flex items-end justify-between gap-2 text-left">
        <span>
          <span className="block text-xs font-bold text-textMuted">{t('rsu.sharePrice')}</span>
          <span className="block text-sm font-extrabold text-app-text">{symbol} <span className="font-bold text-textMuted">{market.toUpperCase()}</span></span>
        </span>
        <span className="text-3xl font-extrabold tabular-nums text-app-text">{price === undefined ? '-' : money(1)}</span>
      </div>
    </div>
  );
}

function ActionCard({ Icon, title, shares, hint, action, disabled, onClick }: { Icon: LucideIcon; title: string; shares: number; hint?: string; action: string; disabled?: boolean; onClick: () => void }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl border border-peachLight bg-surface p-3 ${cardShadow}`}>
      <span className="size-10 shrink-0 rounded-xl bg-peachLight/60 flex items-center justify-center text-peachDark">
        <Icon size={20} strokeWidth={2.4} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold text-textMuted">{title}</p>
        <p className="text-lg font-extrabold tabular-nums text-app-text">{shareCount(shares)} RSU</p>
        {hint && <p className="text-[11px] text-textMuted">{hint}</p>}
      </div>
      <button disabled={disabled} onClick={onClick} className={`${primaryBtn} !w-20 shrink-0 disabled:opacity-40`}>{action}</button>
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
  const [form, setForm] = useSavedForm<{ type: 'add' } | { type: 'vest' } | { type: 'sell'; key: string }>('rsu.form');
  // a cloud sync may change the saved data while this page is open
  useEffect(() => {
    const reload = () => setRsus(loadRsus());
    window.addEventListener(APPLIED_EVENT, reload);
    return () => window.removeEventListener(APPLIED_EVENT, reload);
  }, []);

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
  const pending = rsus.filter(isPending);
  const unvested = pending.reduce((n, r) => n + r.shares, 0);
  // a history-only sale (noDeduct) is not part of what was granted or vested
  const sum = (list: Rsu[]) => list.reduce((n, r) => n + r.shares, 0);
  const own = rsus.filter(r => !r.noDeduct);
  // ponytail: one Sell button, for the company's stock (else the first pool of old entries)
  const sellKey = (pools.find(([key]) => key === `${COMPANY.market}|${COMPANY.symbol}`) ?? pools[0])?.[0];
  const selling = form?.type === 'sell' ? pools.find(([key]) => key === form.key)?.[1] : undefined;
  return (
    <>
      <div className="fade-in px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-app-text">{t('nav.financeRsu')}</h1>
            <p className="text-sm text-textMuted mt-1">{t('rsu.subtitle')}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-4">
          {pools.length === 0 && <PoolCard {...COMPANY} available={0} locked={unvested} onSell={() => {}} />}
          {pools.map(([key, pool]) => <PoolCard key={key} market={pool[0].market} symbol={pool[0].symbol} available={sum(pool)} locked={key === sellKey ? unvested : 0} onSell={() => setForm({ type: 'sell', key })} />)}
          <ActionCard Icon={Gift} title={t('rsu.granted')} shares={sum(own)} hint={unvested ? `${t('rsu.unvested')}: ${shareCount(unvested)}` : undefined} action={t('finance.add')} onClick={() => setForm({ type: 'add' })} />
          <ActionCard Icon={BadgeCheck} title={t('rsu.vested')} shares={sum(own.filter(r => isVested(r, today())))} action={t('rsu.vest')} disabled={!unvested} onClick={() => setForm({ type: 'vest' })} />
          <ActionCard Icon={Banknote} title={t('stock.sold')} shares={sum(rsus.filter(r => r.sold))} action={t('stock.sell')} disabled={!sellKey} onClick={() => setForm({ type: 'sell', key: sellKey })} />
        </div>
      </div>
      {form?.type === 'add' && <GrantForm onClose={() => setForm(null)} onSave={entry => update(list => [...list, entry])} />}
      {form?.type === 'vest' && pending.length > 0 && <VestForm pending={pending} onClose={() => setForm(null)} onSave={(shares, date, price) => update(list => vestRsu(list, shares, date, price, () => crypto.randomUUID()))} />}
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
