import { useEffect, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, subDays, subMonths } from 'date-fns';
import { ArrowLeftRight, CalendarClock, ChartLine, Gift, Info, PiggyBank, SlidersHorizontal, TrendingUp, Wallet, WifiOff } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';
import { EmptyState } from '../../components/shared/EmptyState';
import { Loading } from '../../components/shared/Loading';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { FIELD, useSaved, useSavedForm } from '../../hooks/useSaved';
import { BANKS } from '../../data/banks';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/gymFood';
import { record } from '../../lib/history';
import { formatMoney, loadAccounts, parseAmount } from '../../lib/financeBank';
import { loadExpenses } from '../../lib/financeExpense';
import { loadTrusts } from '../../lib/financeTrust';
import { getPrices, loadLots, loadRsus, priceOn, stockMoney, type Market } from '../../lib/financeStock';
import { assetsAt, exchange, loadRates, overallOf, priceKey, RATES_KEY, type Currency, type Line, type MoneyEvent, type Rates } from '../../lib/financeOverall';
import { BalanceChart } from './BalanceChart';
import { BigInput, Chips, Logo } from './formParts';

type Shown = Currency | 'original'; // original: each amount in its own currency
const CURRENCIES: [Currency, string][] = [['vnd', 'VND'], ['sgd', 'SGD'], ['usd', 'USD']];
// 'mom-' is the old sub app name: kept, users already have data under this key
const CURRENCY_KEY = 'mom-currency'; // only what the page shows, so it is not in the history log
const UNSOLD_KEY = 'mom-count-unsold'; // the same: does income count what is not sold yet
const PARTS = [
  { key: 'bank', stroke: 'stroke-chart1', fill: 'bg-chart1' },
  { key: 'saving', stroke: 'stroke-chart2', fill: 'bg-chart2' },
  { key: 'stock', stroke: 'stroke-chart3', fill: 'bg-chart3' },
  { key: 'rsu', stroke: 'stroke-chart4', fill: 'bg-chart4' },
  { key: 'trust', stroke: 'stroke-chart5', fill: 'bg-chart5' },
] as const;
const SOURCES = ['change', 'savingInterest', 'vest', 'gain', 'trustGain'] as const;
const SOURCE_ICONS = { change: ArrowLeftRight, savingInterest: PiggyBank, vest: Gift, gain: TrendingUp, trustGain: ChartLine };
const card = `rounded-2xl border border-peachLight bg-surface p-4 ${cardShadow}`;
const heading = 'text-sm font-extrabold text-app-text';

const money = (n: number, currency: Currency) =>
  currency === 'usd' ? stockMoney(n, 'nyse') : formatMoney(currency === 'vnd' ? Math.round(n) : n, currency === 'vnd' ? 'vn' : 'sg');

// original view: one text per currency the lines are in. Their amounts must be in VND
const originals = (lines: Line[], rates: Rates) => CURRENCIES.flatMap(([c]) => {
  const rows = lines.filter(l => l.currency === c);
  return rows.length ? [money(exchange(rows.reduce((s, l) => s + l.amount, 0), 'vnd', c, rates), c)] : [];
});

// a tiny part is not nothing
const percent = (share: number) => (share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);

// one card per part (the donut's legend), with the accounts, savings and stocks inside it
function Breakdown({ lines, totals, currency, original }: { lines: Line[]; totals: Record<(typeof PARTS)[number]['key'], number>; currency: Currency; original?: Rates }) {
  const { t, lang } = useLang();
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <>
      {PARTS.map(p => {
        if (totals[p.key] === 0 && !lines.some(l => l.part === p.key)) return null;
        const sums = original ? originals(lines.filter(l => l.part === p.key), original) : [money(totals[p.key], currency)];
        // mixed currencies: one rough total (in VND), the rows keep their own
        const sum = sums.length > 1 ? `≈ ${money(totals[p.key], currency)}` : sums[0];
        return (
        <section key={p.key} className={card}>
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.fill}`} />
            <span className="flex-1 text-sm font-bold text-textMuted">{t(`overall.${p.key}`)}</span>
            <span className="text-sm font-extrabold tabular-nums text-app-text">{sum}</span>
          </div>
          <ul className="mt-2 border-t border-peachLight pt-1 empty:hidden">
            {lines.filter(l => l.part === p.key).map(l => (
              <li key={`${l.name}-${l.date}-${l.bankId}`} className="flex items-center gap-2 py-2 last:pb-0">
                {l.bankId && <Logo bank={BANKS.find(b => b.id === l.bankId)} small />}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-bold text-app-text">{l.name}</span>
                  {l.date && <span className="block text-[11px] text-textMuted">{day(l.date)}</span>}
                </span>
                <span className="whitespace-nowrap text-sm font-extrabold tabular-nums text-app-text">{original ? originals([l], original) : money(l.amount, currency)}</span>
              </li>
            ))}
          </ul>
        </section>
        );
      })}
    </>
  );
}

// how the income number is counted: one "name|formula" per line of the text
function Help({ onClose }: { onClose: () => void }) {
  const { t } = useLang();
  return (
    <FullPageForm title={t('overall.how')} onClose={onClose} footer={null}>
      <dl className="divide-y divide-peachLight">
        {t('overall.incomeHint').split('\n').map(line => {
          const [name, formula] = line.split('|');
          return (
            <div key={name} className="py-3">
              <dt className="text-sm font-extrabold text-app-text">{name}</dt>
              <dd className="mt-1 text-sm tabular-nums text-peachDark">= {formula}</dd>
            </div>
          );
        })}
      </dl>
    </FullPageForm>
  );
}

// income, laid out like Assets: the total, then one card per source with its records
function Income({ perMonth, lines, currency, original, unsold, onUnsold }: { perMonth: number; lines: Line[]; currency: Currency; original?: Rates; unsold: boolean; onUnsold: (v: boolean) => void }) {
  const { t, lang } = useLang();
  const [months, setMonths] = useState(1); // 1: per month, 12: per year
  const [help, setHelp] = useSaved('overall.help', false);
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const scaled = lines.map(l => ({ ...l, amount: l.amount * months }));
  const all = scaled.filter(l => SOURCES.some(p => p === l.part));
  const totals = original && all.length ? originals(all, original) : [money(perMonth * months, currency)];
  const groups = SOURCES.map(part => ({ part, rows: scaled.filter(l => l.part === part) })).filter(g => g.rows.length > 0);

  return (
    <>
      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className={heading}>{t('overall.income')}</h2>
          <button type="button" aria-expanded={help} aria-label={t('overall.how')} onClick={() => setHelp(v => !v)} className="-m-2 p-2 text-textMuted">
            <Info size={16} />
          </button>
        </div>
        {help && <Help onClose={() => setHelp(false)} />}
        <div className="mt-3">
          <Chips title={t('overall.income')} hideTitle cols="grid-cols-2" value={months} onChange={setMonths} options={[[1, t('overall.perMonth')], [12, t('overall.perYear')]]} />
        </div>
        {/* the native box: the shared CheckBox is white, made for the light theme */}
        <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 py-1 text-xs font-bold text-textMuted">
          <input type="checkbox" checked={unsold} onChange={e => onUnsold(e.target.checked)} className="h-4 w-4 accent-peachDark [color-scheme:dark]" />
          {t('overall.unsold')}
        </label>
        <p className="mt-2 break-words text-center text-3xl font-extrabold tabular-nums text-peachDark">{totals.map(x => <span key={x} className="block">{x}</span>)}</p>
      </section>

      {groups.length === 0 && <EmptyState Icon={Wallet} title={t('overall.noIncome')} hint={t('overall.noIncomeHint')} />}
      {groups.map(({ part, rows }) => {
        const Icon = SOURCE_ICONS[part];
        const sum = rows.reduce((s, l) => s + l.amount, 0);
        const sums = original ? originals(rows, original) : [];
        // mixed currencies: one rough total, the rows keep their own
        const total = sums.length === 1 ? sums[0] : `${sums.length ? '≈ ' : ''}${money(sum, currency)}`;
        return (
          <section key={part} className={card}>
            <div className="flex items-center gap-2">
              <Icon size={16} className="shrink-0 text-peachDark" />
              <span className="min-w-0 flex-1 text-sm font-bold text-textMuted">{t(`overall.${part}`)}</span>
              <span className={`text-sm font-extrabold tabular-nums ${sum < 0 ? 'text-red-500' : 'text-app-text'}`}>{total}</span>
            </div>
            <ul className="mt-2 border-t border-peachLight pt-1">
              {rows.map(l => (
                  <li key={`${l.name}-${l.date}-${l.sold}-${l.bankId}-${l.currency}`} className="flex items-center gap-2 py-2 last:pb-0">
                    {l.bankId && <Logo bank={BANKS.find(b => b.id === l.bankId)} small />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="min-w-0 break-words text-xs font-bold text-app-text">{l.name}</span>
                        {/* sold: a solid tag, still held: an outlined one */}
                        {l.sold !== undefined && (
                          <span className={`shrink-0 rounded-full border px-1.5 text-[10px] font-extrabold ${l.sold ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-textMuted/50 text-textMuted'}`}>
                            {t(l.sold ? 'overall.sold' : 'overall.held')}
                          </span>
                        )}
                      </span>
                      {l.date && <span className="block text-[11px] text-textMuted">{t('overall.ends', { date: day(l.date) })}</span>}
                    </span>
                    <span className="whitespace-nowrap text-sm font-extrabold tabular-nums text-app-text">{original ? originals([l], original) : money(l.amount, currency)}</span>
                  </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

const today = () => dateValue(new Date().toISOString());

// bank data, stocks and RSUs
function load() {
  const accounts = loadAccounts();
  return { accounts, lots: loadLots(), rsus: loadRsus(), expenses: loadExpenses(), trusts: loadTrusts() };
}

// today's price of every stock held, and the buy or vest price of entries saved without one
async function withPrices({ accounts, lots, rsus, expenses, trusts }: ReturnType<typeof load>) {
  const now = today();
  const back = (date: string) => format(subDays(parseISO(date), 10), 'yyyy-MM-dd'); // no price on a weekend
  const price = async (market: Market, symbol: string, date: string) => priceOn(await getPrices(market, symbol, back(date), date), date);
  const held = [...lots, ...rsus].filter(x => !x.sold);
  const prices = Object.fromEntries(await Promise.all(held.map(async x => [priceKey(x), await price(x.market, x.symbol, now)] as const)));
  const priced = await Promise.all(lots.map(async l => (l.price ? l : { ...l, price: await price(l.market, l.symbol, l.date) })));
  const vested = await Promise.all(rsus.map(async r => (r.price || r.grant ? r : { ...r, price: await price(r.market, r.symbol, r.date) })));
  // for the chart: today and the same day of each of the 12 months before, with every price since then
  const dates = Array.from({ length: 13 }, (_, i) => format(subMonths(parseISO(now), 12 - i), 'yyyy-MM-dd'));
  const series = Object.fromEntries(await Promise.all([...lots, ...rsus].map(async x => [priceKey(x), await getPrices(x.market, x.symbol, back(dates[0]), now)] as const)));
  return { accounts, lots: priced, rsus: vested, expenses, trusts, prices, dates, series };
}

// part of the whole: each slice has its percentage next to it, the legend under the ring names it
function Donut({ values }: { values: number[] }) {
  const sum = values.reduce((s, v) => s + v, 0);
  const R = 52, C = 2 * Math.PI * R, OUT = 67;
  const lengths = values.map(v => (v / sum) * C);
  const before = (i: number) => lengths.slice(0, i).reduce((s, n) => s + n, 0);
  const gap = values.filter(v => v > 0).length > 1 ? 2.5 : 0;
  // each label sits beside the middle of its slice, counted clockwise from the top
  const labels = values.flatMap((v, i) => {
    if (!v) return [];
    const angle = ((before(i) + lengths[i] / 2) / C) * 2 * Math.PI - Math.PI / 2;
    return [{ i, right: Math.cos(angle) >= 0, x: 64 + Math.cos(angle) * OUT, y: 64 + Math.sin(angle) * OUT, text: percent(v / sum) }];
  });
  // small neighbours would print over each other: push the lower one down
  for (const right of [true, false]) {
    let last = -Infinity;
    for (const l of labels.filter(x => x.right === right).sort((a, b) => a.y - b.y)) last = l.y = Math.max(l.y, last + 11);
  }
  return (
    <svg viewBox="-30 -12 188 152" className="mx-auto h-52 w-full">
      <g transform="rotate(-90 64 64)">
        {values.map((v, i) => v > 0 && (
          <circle
            key={PARTS[i].key} cx="64" cy="64" r={R} fill="none" strokeWidth={15}
            className={PARTS[i].stroke}
            strokeDasharray={`${Math.max(0.5, lengths[i] - gap)} ${C}`}
            strokeDashoffset={-before(i)}
          />
        ))}
      </g>
      {labels.map(l => (
        <text key={PARTS[l.i].key} x={l.x} y={l.y} textAnchor={l.right ? 'start' : 'end'} dominantBaseline="middle" className="fill-app-text text-[10px] font-extrabold tabular-nums">{l.text}</text>
      ))}
    </svg>
  );
}

function RatesForm({ rates, onSave, onClose }: { rates: Rates; onSave: (r: Rates) => void; onClose: () => void }) {
  const { t } = useLang();
  const [sgdText, setSgd] = useSaved(`${FIELD}sgd`, String(rates.sgd));
  const [usdText, setUsd] = useSaved(`${FIELD}usd`, String(rates.usd));
  const [tried, setTried] = useState(false);
  const sgd = parseAmount(sgdText, 'vn');
  const usd = parseAmount(usdText, 'vn');

  function save() {
    setTried(true);
    if (sgd && usd) onSave({ id: rates.id, sgd, usd });
  }

  return (
    <FullPageForm title={t('overall.rates')} onClose={onClose} footer={<button onClick={save} className="w-full h-10 rounded-full bg-gradient-to-b from-peachMid to-peachDark text-pageBottom text-xs font-extrabold active:scale-95 transition-transform">{t('eat.save')}</button>}>
      <div className="space-y-3">
        <BigInput title={t('overall.sgdRate')} inputMode="numeric" value={sgdText} onChange={e => setSgd(e.target.value)} preview={sgd ? formatMoney(sgd, 'vn') : undefined} />
        <BigInput title={t('overall.usdRate')} inputMode="numeric" value={usdText} onChange={e => setUsd(e.target.value)} preview={usd ? formatMoney(usd, 'vn') : undefined} />
        {tried && (!sgd || !usd) && <p role="alert" className="text-center text-xs font-bold text-red-500">{t('overall.needRates')}</p>}
      </div>
    </FullPageForm>
  );
}

const TITLES = { assets: 'nav.financeAssets', income: 'nav.financeIncome', events: 'nav.financeEvents' } as const;

// the Overall tab: three pages over the same numbers
export function OverallScreen({ view }: { view: keyof typeof TITLES }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<Awaited<ReturnType<typeof withPrices>>>();
  const [failed, setFailed] = useState(false);
  const [rates, setRates] = useState(loadRates);
  const [picked, setPicked] = useState<Shown>(() => {
    const saved = localStorage.getItem(CURRENCY_KEY);
    return saved === 'sgd' || saved === 'usd' || saved === 'original' ? saved : 'vnd';
  });
  const [unsold, setUnsold] = useState(() => localStorage.getItem(UNSOLD_KEY) === '1');
  const [editRates, setEditRates] = useSavedForm<boolean>('overall.rates');

  // a cloud sync may change the saved data while this page is open, and a new day may start in the background
  useEffect(() => {
    const reload = () => {
      setRates(loadRates());
      // no total at all beats a wrong one with a stock missing
      withPrices(load()).then(d => { setData(d); setFailed(false); }, () => setFailed(true));
    };
    reload();
    window.addEventListener(APPLIED_EVENT, reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener(APPLIED_EVENT, reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, []);

  function pickCurrency(c: Shown) {
    setPicked(c);
    try { localStorage.setItem(CURRENCY_KEY, c); } catch { /* private mode: it just won't persist */ }
  }

  function pickUnsold(v: boolean) {
    setUnsold(v);
    try { localStorage.setItem(UNSOLD_KEY, v ? '1' : '0'); } catch { /* private mode: it just won't persist */ }
  }

  function saveRates(next: Rates) {
    try { localStorage.setItem(RATES_KEY, JSON.stringify([next])); record('rates', [loadRates()], [next]); } catch { /* private mode: it just won't persist */ }
    setRates(next);
    setEditRates(false);
  }

  const now = today();
  const original = picked === 'original' ? rates : undefined;
  // every number is counted in one currency; original converts back line by line
  const currency: Currency = picked === 'original' ? 'vnd' : picked;
  const o = data && overallOf(data, rates, now, currency, unsold);
  const show = (n: number) => money(n, currency);
  // past points at today's rates; the last one is the total above. Months before there was anything are left out
  const past = data && o && view === 'assets'
    ? data.dates.map(date => ({ date, value: date === now ? o.total : assetsAt(data, date, rates, currency, x => priceOn(data.series[priceKey(x)], date)) }))
    : [];
  const history = past.slice(Math.max(0, past.findIndex(p => p.value !== 0)));
  const values = o ? PARTS.map(p => Math.max(0, o.assets[p.key])) : [];
  const sum = values.reduce((s, v) => s + v, 0);
  const day = (d: string) => new Date(`${d}T00:00`);
  const when = (e: MoneyEvent) => {
    const days = differenceInCalendarDays(parseISO(e.date), parseISO(now));
    if (days < 0 || (days === 0 && e.kind === 'saving')) return t('overall.matured');
    return days === 0 ? t('overall.today') : t('overall.inDays', { n: days });
  };
  const title = (e: MoneyEvent) => t(e.kind === 'saving' ? 'overall.savingDue' : 'overall.vest');

  return (
    <>
      <div className="fade-in px-4 pt-6 pb-4 space-y-3">
        <div>
          <h1 className="text-2xl font-extrabold text-app-text">{t(TITLES[view])}</h1>
          {view === 'assets' && <p className="text-sm text-textMuted mt-1">{t('overall.subtitle')}</p>}
        </div>
        {/* events show each amount in its own currency */}
        {view !== 'events' && <Chips title={t('overall.total')} hideTitle cols="grid-cols-4" value={picked} onChange={pickCurrency} options={[['original', t('overall.original')] as [Shown, string], ...CURRENCIES]} />}

        {!failed && !data && <Loading title={t('stock.loading')} />}
        {failed && !data && <EmptyState Icon={WifiOff} title={t('stock.noPrices')} />}

        {o && view === 'assets' && (
          <>
            <section className={card}>
              <p className="text-xs font-extrabold uppercase text-textMuted">{t('overall.total')}</p>
              <p className="mt-1 break-words text-3xl font-extrabold text-peachDark">{original && sum > 0 ? originals(o.lines.filter(l => PARTS.some(p => p.key === l.part)), original).map(x => <span key={x} className="block">{x}</span>) : show(o.total)}</p>
              {o.locked > 0 && <p className="mt-1 text-xs font-bold text-textMuted">{t('overall.locked', { amount: original ? money(exchange(o.locked, 'vnd', 'usd', original), 'usd') : show(o.locked) })}</p>}
              <button onClick={() => setEditRates(true)} className="mt-3 flex min-h-8 items-center gap-1.5 rounded-full border border-peachLight bg-surface px-3 py-1 text-[11px] font-extrabold text-textMuted active:scale-95 transition-transform">
                <SlidersHorizontal size={13} className="shrink-0 text-peachDark" />
                <span className="tabular-nums">1 SGD = {formatMoney(rates.sgd, 'vn')} · 1 USD = {formatMoney(rates.usd, 'vn')}</span>
              </button>
              <BalanceChart title={t('overall.chart')} points={history} format={show} />
              {sum > 0
                ? <div className="-mb-2 mt-3"><Donut values={values} /></div>
                : <EmptyState compact Icon={Wallet} title={t('overall.empty')} />}
            </section>
            <Breakdown lines={o.lines} totals={o.assets} currency={currency} original={original} />
          </>
        )}

        {o && view === 'income' && <Income perMonth={o.perMonth} lines={o.lines} currency={currency} original={original} unsold={unsold} onUnsold={pickUnsold} />}

        {o && view === 'events' && o.events.length === 0 && <EmptyState Icon={CalendarClock} title={t('overall.noEvents')} hint={t('overall.noEventsHint')} />}
        {/* one card per month, the events are already sorted by date */}
        {o && view === 'events' && [...new Set(o.events.map(e => e.date.slice(0, 7)))].map(month => (
          <section key={month} className={card}>
            <h2 className={`${heading} capitalize`}>{day(`${month}-01`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' })}</h2>
            <ul className="mt-2 border-t border-peachLight pt-1">
              {o.events.filter(e => e.date.startsWith(month)).map(e => {
                return (
                  <li key={`${e.kind}-${e.key}`} className="flex items-start gap-2.5 py-3 last:pb-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-peachLight/60 text-base font-extrabold text-app-text">{day(e.date).getDate()}</span>
                    {/* two lines of their own: a long date below must not squeeze the name above */}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="min-w-0 break-words text-xs font-bold text-app-text">{title(e)}</span>
                        <span className="whitespace-nowrap text-sm font-extrabold tabular-nums text-peachDark">{e.shares === undefined ? `+${money(e.amount, e.currency)}` : `+${e.shares.toLocaleString('en-US', { maximumFractionDigits: 4 })} RSU`}</span>
                      </span>
                      <span className="mt-0.5 flex justify-between gap-2 text-[11px] text-textMuted">
                        <span className="min-w-0 break-words">{e.name}</span>
                        <span className="whitespace-nowrap">{when(e)}</span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {editRates && <RatesForm rates={rates} onSave={saveRates} onClose={() => setEditRates(false)} />}
    </>
  );
}
