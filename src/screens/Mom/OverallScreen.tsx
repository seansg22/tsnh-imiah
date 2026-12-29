import { useEffect, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { ChevronDown, Gift, Info, Percent, PiggyBank, SlidersHorizontal, TrendingUp, Wallet } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import { cardShadow } from '../../components/shared/cardStyle';
import { FullPageForm } from '../../components/shared/FullPageForm';
import { APPLIED_EVENT } from '../../lib/cloudSync';
import { dateValue } from '../../lib/dadFood';
import { record } from '../../lib/history';
import { formatMoney, parseAmount } from '../../lib/momBank';
import { loadAndPost } from '../../lib/momPost';
import { getPrices, loadLots, loadRsus, priceOn, stockMoney, type Market } from '../../lib/momStock';
import { loadRates, overallOf, priceKey, RATES_KEY, type Currency, type Line, type MoneyEvent, type Part, type Rates } from '../../lib/momOverall';
import { BigInput, Chips } from './formParts';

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

// expected income: one number for the picked period, then one row per source. One button opens all their items
function Income({ perMonth, lines, currency, unsold, onUnsold }: { perMonth: number; lines: Line[]; currency: Currency; unsold: boolean; onUnsold: (v: boolean) => void }) {
  const { t, lang } = useLang();
  const [months, setMonths] = useState(1); // 1: per month, 12: per year
  const [help, setHelp] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // a lone item with no date or sold tag is already named on its source row, there is nothing to open
  const hasItems = lines.some(l => SOURCES.some(p => p === l.part) && (l.date || l.sold !== undefined || lines.filter(x => x.part === l.part).length > 1));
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
      {help && <p className="fade-in mt-2 rounded-xl bg-warm px-3 py-2 text-[11px] text-textMuted">{t('overall.incomeHint')}</p>}
      <div className="mt-3">
        <Chips title={t('overall.income')} hideTitle cols="grid-cols-2" value={months} onChange={setMonths} options={[[1, t('overall.perMonth')], [12, t('overall.perYear')]]} />
      </div>
      {/* the native box: the shared CheckBox is white, made for the light theme */}
      <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 py-1 text-xs font-bold text-textMuted">
        <input type="checkbox" checked={unsold} onChange={e => onUnsold(e.target.checked)} className="h-4 w-4 accent-peachDark [color-scheme:dark]" />
        {t('overall.unsold')}
      </label>
      <p className="mt-2 break-words text-center text-3xl font-extrabold tabular-nums text-peachDark">{show(perMonth)}</p>
      <ul className="mt-2 divide-y divide-peachLight">
        {SOURCES.map(part => {
          const rows = lines.filter(l => l.part === part);
          if (!rows.length) return null;
          const sum = rows.reduce((s, l) => s + l.amount, 0);
          const share = Math.round((sum / perMonth) * 100);
          const Icon = SOURCE_ICONS[part];
          // one item with nothing more to tell: its name fits on the source row, a list would repeat the amount
          const single = rows.length === 1 && !rows[0].date && rows[0].sold === undefined;
          return (
            <li key={part}>
              <div className="flex items-center gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-peachLight/60 text-peachDark">
                  <Icon size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-extrabold text-app-text">{t(`overall.${part}`)}</span>
                  <span className="block truncate text-[11px] text-textMuted">{single && `${rows[0].name} · `}{sum > 0 && perMonth > 0 ? `${share || '<1'}%` : ''}</span>
                </span>
                <span className={`whitespace-nowrap text-xs font-extrabold tabular-nums ${sum < 0 ? 'text-red-500' : 'text-app-text'}`}>{show(sum)}</span>
              </div>
              <ul className={`mb-3 space-y-2 ${expanded && !single ? 'fade-in' : 'hidden'}`}>
                {rows.map(l => (
                  <li key={`${l.name}-${l.date}-${l.sold}`} className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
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
      {hasItems && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(v => !v)} className="flex w-full items-center justify-center gap-1 pt-2 text-xs font-extrabold text-peachDark">
          {t(expanded ? 'overall.less' : 'overall.details')}
          <ChevronDown size={14} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </section>
  );
}

const today = () => dateValue(new Date().toISOString());

// bank data (with what came due added), stocks and RSUs
function load() {
  const accounts = loadAndPost();
  return { accounts, lots: loadLots(), rsus: loadRsus() };
}

// today's price of every stock held, and the buy or vest price of entries saved without one
async function withPrices({ accounts, lots, rsus }: ReturnType<typeof load>) {
  const now = today();
  const back = (date: string) => format(subDays(parseISO(date), 10), 'yyyy-MM-dd'); // no price on a weekend
  const price = async (market: Market, symbol: string, date: string) => priceOn(await getPrices(market, symbol, back(date), date), date);
  const held = [...lots, ...rsus].filter(x => !x.sold);
  const prices = Object.fromEntries(await Promise.all(held.map(async x => [priceKey(x), await price(x.market, x.symbol, now)] as const)));
  const priced = await Promise.all(lots.map(async l => (l.price ? l : { ...l, price: await price(l.market, l.symbol, l.date) })));
  const vested = await Promise.all(rsus.map(async r => (r.price ? r : { ...r, price: await price(r.market, r.symbol, r.date) })));
  return { accounts, lots: priced, rsus: vested, prices };
}

// part of the whole: the ring, with the picked part named in the middle
function Donut({ values, picked, onPick }: { values: number[]; picked: number; onPick: (i: number) => void }) {
  const { t } = useLang();
  const sum = values.reduce((s, v) => s + v, 0);
  const R = 52, C = 2 * Math.PI * R;
  const lengths = values.map(v => (v / sum) * C);
  const gap = values.filter(v => v > 0).length > 1 ? 2.5 : 0;
  return (
    <div className="relative mx-auto h-44 w-44">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        {values.map((v, i) => v > 0 && (
          <circle
            key={PARTS[i].key} cx="64" cy="64" r={R} fill="none" strokeWidth={picked === i ? 20 : 15} onClick={() => onPick(i)}
            className={`${PARTS[i].stroke} cursor-pointer transition-[stroke-width]`}
            strokeDasharray={`${Math.max(0.5, lengths[i] - gap)} ${C}`}
            strokeDashoffset={-lengths.slice(0, i).reduce((s, n) => s + n, 0)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold tabular-nums text-app-text">{Math.round((values[picked] / sum) * 100)}%</span>
        <span className="text-xs font-bold text-textMuted">{t(`overall.${PARTS[picked].key}`)}</span>
      </div>
    </div>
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
  const [picked, setPicked] = useState<number>();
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
  // the biggest part until one is tapped
  const shown = picked !== undefined && values[picked] > 0 ? picked : values.indexOf(Math.max(...values));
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
            </section>

            <section className={card}>
              <h2 className={heading}>{t('overall.assets')}</h2>
              {sum > 0 ? (
                <>
                  <div className="my-3"><Donut values={values} picked={shown} onPick={setPicked} /></div>
                  <ul>
                    {PARTS.map((p, i) => (
                      <li key={p.key}>
                        <button type="button" aria-pressed={shown === i} disabled={!values[i]} onClick={() => setPicked(i)} className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left ${shown === i ? 'bg-peachLight/60' : ''}`}>
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.fill}`} />
                          <span className="flex-1 text-xs font-bold text-textMuted">{t(`overall.${p.key}`)}</span>
                          <span className="text-xs font-extrabold tabular-nums text-app-text">{show(o.assets[p.key])}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="mt-2 text-sm text-textMuted">{t('overall.empty')}</p>}
            </section>

            <Income perMonth={o.perMonth} lines={o.lines} currency={currency} unsold={unsold} onUnsold={pickUnsold} />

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
