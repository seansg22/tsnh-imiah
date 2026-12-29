import { useEffect, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { ChevronDown, Gift, Info, Percent, PiggyBank, Receipt, SlidersHorizontal, TrendingUp, Wallet } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { BANKS } from '../../data/banks';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/dadFood';
import { record } from '../../lib/history';
import { formatMoney, parseAmount } from '../../lib/momBank';
import { loadAndPost } from '../../lib/momPost';
import { loadExpenses, type Category } from '../../lib/momExpense';
import { getPrices, loadLots, loadRsus, priceOn, stockMoney, type Market } from '../../lib/momStock';
import { loadRates, overallOf, priceKey, RATES_KEY, type Currency, type Line, type MoneyEvent, type Part, type Rates } from '../../lib/momOverall';
import { BigInput, Chips, Logo } from './formParts';
import { CATEGORY_ICONS } from './categoryIcons';

const CURRENCIES: [Currency, string][] = [['vnd', 'VND'], ['sgd', 'SGD'], ['usd', 'USD']];
const CURRENCY_KEY = 'mom-currency'; // only what the page shows, so it is not in the history log
const UNSOLD_KEY = 'mom-count-unsold'; // the same: does income count what is not sold yet
const PARTS = [
  { key: 'bank', stroke: 'stroke-chart1', fill: 'bg-chart1' },
  { key: 'saving', stroke: 'stroke-chart2', fill: 'bg-chart2' },
  { key: 'stock', stroke: 'stroke-chart3', fill: 'bg-chart3' },
  { key: 'rsu', stroke: 'stroke-chart4', fill: 'bg-chart4' },
] as const;
const SOURCES = ['salary', 'interest', 'savingInterest', 'vest', 'gain'] as const;
const EVENT_ICONS = { saving: PiggyBank, salary: Wallet, interest: Percent, vest: Gift };
const SOURCE_ICONS = { salary: Wallet, interest: Percent, savingInterest: PiggyBank, vest: Gift, gain: TrendingUp };
const FEW = 5; // events shown before "show all"
const card = `rounded-2xl border border-peachLight bg-surface p-4 ${cardShadow}`;
const heading = 'text-sm font-extrabold text-app-text';

const money = (n: number, currency: Currency) =>
  currency === 'usd' ? stockMoney(n, 'nyse') : formatMoney(currency === 'vnd' ? Math.round(n) : n, currency === 'vnd' ? 'vn' : 'sg');

// a tiny part is not nothing
const percent = (share: number) => (share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`);

// the accounts, savings and stocks inside the total, grouped by part
function Breakdown({ lines, parts, currency }: { lines: Line[]; parts: readonly Part[]; currency: Currency }) {
  const { t, lang } = useLang();
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="fade-in space-y-3">
      {parts.map(part => {
        const rows = lines.filter(l => l.part === part);
        return rows.length > 0 && (
          <div key={part}>
            <p className="flex justify-between gap-2 border-b border-peachLight pb-1 text-xs font-extrabold text-peachDark">
              <span>{t(`overall.${part}`)}</span>
              <span className="tabular-nums">{money(rows.reduce((s, l) => s + l.amount, 0), currency)}</span>
            </p>
            <ul>
              {rows.map(l => (
                <li key={`${l.name}-${l.date}`} className="flex justify-between gap-2 pt-1.5 text-xs">
                  <span className="min-w-0 truncate font-bold text-textMuted">{l.name}{l.date && ` · ${day(l.date)}`}</span>
                  <span className="whitespace-nowrap font-extrabold tabular-nums text-app-text">{money(l.amount, currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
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

// expected income: one number for the picked period, then one row per source, each opening its own items
function Income({ perMonth, spentPerMonth, spending, lines, currency, unsold, onUnsold }: { perMonth: number; spentPerMonth: number; spending: [string, number][]; lines: Line[]; currency: Currency; unsold: boolean; onUnsold: (v: boolean) => void }) {
  const { t, lang } = useLang();
  const [months, setMonths] = useState(1); // 1: per month, 12: per year
  const [help, setHelp] = useState(false);
  const [opened, setOpened] = useState<string[]>([]); // the rows showing their items
  const toggle = (row: string) => setOpened(list => (list.includes(row) ? list.filter(x => x !== row) : [...list, row]));
  const arrow = (open: boolean) => <ChevronDown size={14} className={`shrink-0 text-textMuted transition-transform ${open ? 'rotate-180' : ''}`} />;
  const show = (n: number) => money(n * months, currency);
  const day = (d: string) => new Date(`${d}T00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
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
      <p className="mt-2 break-words text-center text-3xl font-extrabold tabular-nums text-peachDark">{perMonth < spentPerMonth && '-'}{show(Math.abs(perMonth - spentPerMonth))}</p>
      <ul className="mt-2 divide-y divide-peachLight">
        {SOURCES.map(part => {
          const rows = lines.filter(l => l.part === part);
          if (!rows.length) return null;
          const sum = rows.reduce((s, l) => s + l.amount, 0);
          const share = Math.round((sum / perMonth) * 100);
          const Icon = SOURCE_ICONS[part];
          // one item with nothing more to tell: its name fits on the source row, a list would repeat the amount
          // account interest names its account only in the details
          const single = part !== 'interest' && rows.length === 1 && !rows[0].date && rows[0].sold === undefined;
          const open = !single && opened.includes(part);
          return (
            <li key={part}>
              <button type="button" disabled={single} aria-expanded={single ? undefined : open} onClick={() => toggle(part)} className="flex w-full items-center gap-3 py-3 text-left">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-peachLight/60 text-peachDark">
                  <Icon size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-extrabold text-app-text">{t(`overall.${part}`)}</span>
                  <span className="block truncate text-[11px] text-textMuted">{single && `${rows[0].name} · `}{sum > 0 && perMonth > 0 ? `${share || '<1'}%` : ''}</span>
                </span>
                <span className={`whitespace-nowrap text-xs font-extrabold tabular-nums ${sum < 0 ? 'text-red-500' : 'text-app-text'}`}>{show(sum)}</span>
                {/* kept when there is nothing to open, so the amounts stay in line */}
                <span className={single ? 'invisible' : ''}>{arrow(open)}</span>
              </button>
              <ul className={`mb-3 space-y-2 ${open ? 'fade-in' : 'hidden'}`}>
                {rows.map(l => (
                  <li key={`${l.name}-${l.date}-${l.sold}`} className="flex items-center justify-between gap-2">
                    {l.bankId && <Logo bank={BANKS.find(b => b.id === l.bankId)} small />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-app-text">{l.name}</span>
                        {/* sold: a solid tag, still held: an outlined one */}
                        {l.sold !== undefined && (
                          <span className={`shrink-0 rounded-full border px-1.5 text-[10px] font-extrabold ${l.sold ? 'border-peachDark bg-peachDark text-pageBottom' : 'border-textMuted/50 text-textMuted'}`}>
                            {t(l.sold ? 'overall.sold' : 'overall.held')}
                          </span>
                        )}
                      </span>
                      {l.date && <span className="block text-[11px] text-textMuted">{t('overall.ends', { date: day(l.date) })}</span>}
                    </span>
                    <span className="whitespace-nowrap text-xs font-bold tabular-nums text-textMuted">{show(l.amount)}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
      {spentPerMonth > 0 && (
        <div className="border-t border-peachLight">
          <button type="button" aria-expanded={opened.includes('spending')} onClick={() => toggle('spending')} className="flex w-full items-center gap-3 py-3 text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-peachLight/60 text-peachDark">
              <Receipt size={17} />
            </span>
            <span className="flex-1 text-xs font-extrabold text-app-text">{t('overall.spending')}</span>
            <span className="whitespace-nowrap text-xs font-extrabold tabular-nums text-red-500">-{show(spentPerMonth)}</span>
            {arrow(opened.includes('spending'))}
          </button>
          {opened.includes('spending') && (
            <ul className="fade-in mb-3 space-y-2">
              {spending.map(([category, n]) => {
                const CategoryIcon = CATEGORY_ICONS[category as Category] ?? Receipt;
                return (
                  <li key={category} className="flex items-center gap-2 text-xs">
                    <span className="flex w-7 shrink-0 justify-center text-peachDark">
                      <CategoryIcon size={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold text-app-text">{t(`expense.cat_${category as Category}`)}</span>
                    <span className="whitespace-nowrap font-bold tabular-nums text-textMuted">{show(n)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

const today = () => dateValue(new Date().toISOString());

// bank data (with what came due added), stocks and RSUs
function load() {
  const accounts = loadAndPost();
  return { accounts, lots: loadLots(), rsus: loadRsus(), expenses: loadExpenses() };
}

// today's price of every stock held, and the buy or vest price of entries saved without one
async function withPrices({ accounts, lots, rsus, expenses }: ReturnType<typeof load>) {
  const now = today();
  const back = (date: string) => format(subDays(parseISO(date), 10), 'yyyy-MM-dd'); // no price on a weekend
  const price = async (market: Market, symbol: string, date: string) => priceOn(await getPrices(market, symbol, back(date), date), date);
  const held = [...lots, ...rsus].filter(x => !x.sold);
  const prices = Object.fromEntries(await Promise.all(held.map(async x => [priceKey(x), await price(x.market, x.symbol, now)] as const)));
  const priced = await Promise.all(lots.map(async l => (l.price ? l : { ...l, price: await price(l.market, l.symbol, l.date) })));
  const vested = await Promise.all(rsus.map(async r => (r.price ? r : { ...r, price: await price(r.market, r.symbol, r.date) })));
  return { accounts, lots: priced, rsus: vested, expenses, prices };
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
  const [sgdText, setSgd] = useState(String(rates.sgd));
  const [usdText, setUsd] = useState(String(rates.usd));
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

export function OverallScreen() {
  const { t, lang } = useLang();
  const [data, setData] = useState<Awaited<ReturnType<typeof withPrices>>>();
  const [rates, setRates] = useState(loadRates);
  const [currency, setCurrency] = useState<Currency>(() => {
    const saved = localStorage.getItem(CURRENCY_KEY);
    return saved === 'sgd' || saved === 'usd' ? saved : 'vnd';
  });
  const [unsold, setUnsold] = useState(() => localStorage.getItem(UNSOLD_KEY) === '1');
  const [editRates, setEditRates] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState(false); // the total showing its breakdown

  // a cloud sync may change the saved data while this page is open, and a new day may start in the background
  useEffect(() => {
    const reload = () => {
      setRates(loadRates());
      withPrices(load()).then(setData);
    };
    reload();
    window.addEventListener(APPLIED_EVENT, reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener(APPLIED_EVENT, reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, []);

  function pickCurrency(c: Currency) {
    setCurrency(c);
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
  const o = data && overallOf(data, rates, now, currency, unsold);
  const show = (n: number) => money(n, currency);
  const values = o ? PARTS.map(p => Math.max(0, o.assets[p.key])) : [];
  const sum = values.reduce((s, v) => s + v, 0);
  const day = (d: string) => new Date(`${d}T00:00`);
  const when = (e: MoneyEvent) => {
    const days = differenceInCalendarDays(parseISO(e.date), parseISO(now));
    if (days < 0 || (days === 0 && e.kind === 'saving')) return t('overall.matured');
    return days === 0 ? t('overall.today') : t('overall.inDays', { n: days });
  };
  const title = (e: MoneyEvent) => t(e.kind === 'saving' ? 'overall.savingDue' : e.kind === 'salary' ? 'overall.salary' : e.kind === 'interest' ? 'overall.interest' : 'overall.vest');

  return (
    <>
      <div className="fade-in px-4 pt-6 pb-4 space-y-3">
        <div>
          <h1 className="text-2xl font-extrabold text-app-text">{t('overall.title')}</h1>
          <p className="text-sm text-textMuted mt-1">{t('overall.subtitle')}</p>
        </div>
        <Chips title={t('overall.total')} hideTitle cols="grid-cols-3" value={currency} onChange={pickCurrency} options={CURRENCIES} />

        {o && (
          <>
            <section className={`rounded-3xl border border-peachDark/40 bg-gradient-to-br from-peachLight to-surface p-5 ${cardShadow}`}>
              <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="block w-full text-left">
                <span className="flex items-center justify-between text-xs font-extrabold uppercase text-textMuted">
                  {t('overall.total')}
                  <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                </span>
                <span className="mt-1 block break-words text-3xl font-extrabold text-peachDark">{show(o.total)}</span>
                {o.locked > 0 && <span className="mt-1 block text-xs font-bold text-textMuted">{t('overall.locked', { amount: show(o.locked) })}</span>}
              </button>
              {open && <div className="mt-3"><Breakdown lines={o.lines} parts={PARTS.map(p => p.key)} currency={currency} /></div>}
              <button onClick={() => setEditRates(true)} className="mt-3 flex min-h-8 items-center gap-1.5 rounded-full border border-peachLight bg-surface px-3 py-1 text-[11px] font-extrabold text-textMuted active:scale-95 transition-transform">
                <SlidersHorizontal size={13} className="shrink-0 text-peachDark" />
                <span className="tabular-nums">S$1 = {formatMoney(rates.sgd, 'vn')} · $1 = {formatMoney(rates.usd, 'vn')}</span>
              </button>
              {sum > 0 ? (
                <div className="mt-2">
                  <div className="my-3"><Donut values={values} /></div>
                  <ul>
                    {PARTS.map(p => (
                      <li key={p.key} className="flex items-center gap-2 px-2 py-1.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.fill}`} />
                          <span className="flex-1 text-xs font-bold text-textMuted">{t(`overall.${p.key}`)}</span>
                          <span className="text-xs font-extrabold tabular-nums text-app-text">{show(o.assets[p.key])}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <p className="mt-3 text-sm text-textMuted">{t('overall.empty')}</p>}
            </section>

            <Income perMonth={o.perMonth} spentPerMonth={o.spentPerMonth} spending={o.spending} lines={o.lines} currency={currency} unsold={unsold} onUnsold={pickUnsold} />

            <section className={card}>
              <h2 className={heading}>{t('overall.events')}</h2>
              {o.events.length === 0 && <p className="mt-2 text-sm text-textMuted">{t('overall.noEvents')}</p>}
              <ul className="mt-1 divide-y divide-peachLight">
                {(showAll ? o.events : o.events.slice(0, FEW)).map(e => {
                  const Icon = EVENT_ICONS[e.kind];
                  return (
                    <li key={`${e.kind}-${e.key}`} className="flex items-center gap-3 py-2.5">
                      <span className="flex w-10 shrink-0 flex-col items-center rounded-xl bg-peachLight/60 py-1 leading-tight">
                        <span className="text-base font-extrabold text-app-text">{day(e.date).getDate()}</span>
                        {/* "Th1": the vi month name "tháng 1" does not fit the box */}
                        <span className="whitespace-nowrap text-[10px] font-bold uppercase text-textMuted">{lang === 'vi' ? `Th${day(e.date).getMonth() + 1}` : day(e.date).toLocaleDateString('en-US', { month: 'short' })}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-xs font-extrabold text-app-text">
                          <Icon size={13} className="shrink-0 text-peachDark" />
                          <span className="truncate">{title(e)}</span>
                        </span>
                        <span className="block truncate text-[11px] text-textMuted">{when(e)} · {e.name}</span>
                      </span>
                      <span className="text-xs font-extrabold tabular-nums text-peachDark">+{money(e.amount, e.currency)}</span>
                    </li>
                  );
                })}
              </ul>
              {o.events.length > FEW && (
                <button onClick={() => setShowAll(v => !v)} className="mt-1 w-full py-1.5 text-xs font-extrabold text-peachDark">
                  {showAll ? t('overall.less') : t('overall.all', { n: o.events.length })}
                </button>
              )}
            </section>
          </>
        )}
      </div>
      {editRates && <RatesForm rates={rates} onSave={saveRates} onClose={() => setEditRates(false)} />}
    </>
  );
}
