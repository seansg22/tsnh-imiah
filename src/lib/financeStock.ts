import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { formatMoney, plain } from './financeBank';
import { loadExpenses, type Category, type Expense } from './financeExpense';
import { loadTrusts, type TrustEntry } from './financeTrust';

export type Market = 'hose' | 'nasdaq' | 'nyse'; // hose is in VND, the others in USD
// one buy. amount: money paid. price: paid per share; not set (old lots, or a buy by money with the
// price left as suggested) means that day's price from the API. Shares are always amount / price.
export interface Lot { id: string; market: Market; symbol: string; amount: number; date: string; price?: number; accountId?: string; paid?: number; sold?: Sold }
// price: per share, in the stock's currency. accountId and received: the bank account the money went to,
// and how much, in the account's currency (VND for HOSE, SGD for the US markets). Not set on old sales.
export interface Sold { date: string; price: number; accountId?: string; received?: number }
export interface Price { date: string; price: number } // one per day, oldest first

// 'mom-' is the old sub app name: kept, users already have data under this key
export const STOCK_KEY = 'mom-stocks';

export function loadLots(): Lot[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STOCK_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

const DAY = 'yyyy-MM-dd';
// exchange time: a daily bar's timestamp is near the local midnight or open
const ZONE = { hose: 'Asia/Ho_Chi_Minh', nasdaq: 'America/New_York', nyse: 'America/New_York', forex: 'UTC' };
const REGION = { hose: 'VN', nasdaq: 'US', nyse: 'US', forex: 'GB' };
// forex: exchange rates come from the same API, through the same queue and cache
type Source = Market | 'forex';
// view: keys are left out of cloud sync
const CACHE = 'view:price:';

// the free plan allows 5 calls a minute: calls line up, the 6th waits for a free slot
const WAIT = 70_000; // a minute, plus a margin for the server's own clock
const sent: number[] = [];
let line = Promise.resolve();
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
function slot() {
  return (line = line.then(async () => {
    if (sent.length >= 5) await wait(sent[sent.length - 5] + WAIT - Date.now());
    sent.push(Date.now());
  }));
}

async function fetchBars(market: Source, symbol: string, key: string): Promise<Price[]> {
  // ponytail: 1000 daily bars (about 4 years), an older date gets the oldest one. Page with `et` if that shows
  const [kind, limit] = market === 'forex' ? ['forex', 1] : ['stock', 1000]; // a rate: only the latest is used
  const url = `https://api-free.itick.org/${kind}/kline?region=${REGION[market]}&code=${encodeURIComponent(symbol)}&kType=8&limit=${limit}`;
  const get = async () => {
    await slot();
    return fetch(url, { headers: { accept: 'application/json', token: key } });
  };
  let res = await get();
  // calls made before a page reload still count on the server
  for (let retry = 0; res.status === 429 && retry < 3; retry++) {
    await wait(WAIT);
    res = await get();
  }
  const body: { code?: number; data?: { t: number; c: number }[] } | undefined = res.ok ? await res.json() : undefined;
  if (!body || body.code) throw new Error(`no price for ${symbol} (${res.status})`);
  const data = body.data ?? []; // empty: the API does not have this stock
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE[market] }); // en-CA writes yyyy-MM-dd
  return data.map(bar => ({ date: day.format(bar.t), price: bar.c })).sort((a, b) => a.date.localeCompare(b.date));
}

type Saved = { at: number; bars: Price[] }; // no bars: the API has nothing for this stock
const loading = new Map<string, Promise<Price[]>>();
const kept = new Map<string, Saved>(); // in memory too: localStorage may be full

// the newer of the two copies (another tab writes localStorage)
function readSaved(id: string): Saved | undefined {
  let stored: Saved | undefined;
  try { stored = JSON.parse(localStorage.getItem(id) ?? 'null') ?? undefined; } catch { /* bad or blocked */ }
  const mine = kept.get(id);
  return mine && !(stored && stored.at >= mine.at) ? mine : stored;
}

const isFresh = (saved: Saved | undefined) => !!saved && Date.now() - saved.at < 86_400_000;

async function refresh(market: Source, symbol: string, key: string, id: string): Promise<Price[]> {
  const saved = readSaved(id); // another tab may have just fetched it
  if (isFresh(saved)) return saved!.bars;
  const bars = await fetchBars(market, symbol, key);
  const next = { at: Date.now(), bars: bars.length ? bars : saved?.bars ?? [] };
  kept.set(id, next);
  try { localStorage.setItem(id, JSON.stringify(next)); } catch { /* full: kept in memory only */ }
  return next.bars;
}

// every daily close of one stock, kept for 24 hours (removing the stock keeps it).
// A failed refresh gives the old prices; with none it throws.
async function loadBars(market: Source, symbol: string, key: string): Promise<Price[]> {
  const id = `${CACHE}${market}:${symbol}`;
  const saved = readSaved(id);
  let got = isFresh(saved) ? Promise.resolve(saved!.bars) : loading.get(id);
  if (!got) {
    // one tab at a time asks for a stock, the others then read what it saved
    const run = () => refresh(market, symbol, key, id);
    got = (globalThis.navigator?.locks ? navigator.locks.request(id, run) : run()).then(bars => {
      loading.delete(id);
      return bars;
    }, error => {
      setTimeout(() => loading.delete(id), 60_000); // do not spend the quota retrying at once
      if (saved?.bars.length) return saved.bars;
      throw error;
    });
    loading.set(id, got);
  }
  const bars = await got;
  if (!bars.length) throw new Error(`no price for ${symbol}`);
  return bars;
}

// the cached close of a currency pair, e.g. USDVND. Stays after the 24 hours until a new one arrives
export const cachedRate = (pair: string) => readSaved(`${CACHE}forex:${pair}`)?.bars.at(-1)?.price;

// fills that cache. A failure keeps what is there
export async function fetchRates() {
  const key = import.meta.env.VITE_ITICK_API_KEY as string | undefined;
  if (key) await Promise.all(['USDSGD', 'USDVND'].map(pair => loadBars('forex', pair, key).catch(() => {})));
}

// without a key (tests, local dev). Stable: a symbol has the same price on a day on every load.
function mockBars(market: Market, symbol: string, days: Date[]): Price[] {
  const seed = [...symbol].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const base = market === 'hose' ? 10_000 + seed * 90 : 10 + seed * 0.3;
  const round = (n: number) => (market === 'hose' ? Math.round(n / 100) * 100 : Math.round(n * 100) / 100);
  return days.map(date => {
    const n = differenceInCalendarDays(date, new Date(2000, 0, 1));
    const wave = 0.18 * Math.sin(n / 47 + seed) + 0.07 * Math.sin(n / 11 + seed * 2) + 0.03 * Math.sin(n / 2.3 + seed);
    return { date: format(date, DAY), price: round(base * (1 + wave)) };
  });
}

// one price for every day from `from` to `to`: a day without trading has the close before it
export async function getPrices(market: Market, symbol: string, from: string, to: string): Promise<Price[]> {
  const end = parseISO(to);
  const count = differenceInCalendarDays(end, parseISO(from)) + 1;
  const days = Array.from({ length: count }, (_, i) => subDays(end, count - 1 - i));
  const key = import.meta.env.VITE_ITICK_API_KEY as string | undefined;
  if (!key) return mockBars(market, symbol, days);
  const bars = await loadBars(market, symbol, key);
  return days.map(d => {
    const date = format(d, DAY);
    return { date, price: priceOn(bars, date) };
  });
}

// called when the app opens, so the prices are there (or on the way) before a Finance page is entered
export function prefetchPrices() {
  const today = format(new Date(), DAY);
  const codes = new Map([...loadLots(), ...loadRsus()].map(x => [`${x.market}:${x.symbol}`, x]));
  // a failure is shown by the page that needs the price
  codes.forEach(x => getPrices(x.market, x.symbol, today, today).catch(() => {}));
  fetchRates(); // after the prices: rates have a fallback to show, a vest cannot save without its price
}

// the price of that day, or of the last day before it (no trading on weekends)
export const priceOn = (prices: Price[], date: string) =>
  (prices.findLast(p => p.date <= date) ?? prices[0]).price;

// shares are fractional: the user buys by money. A sold lot is valued at its sell price.
export function resultOf(lot: Lot, prices: Price[]) {
  const buyPrice = lot.price ?? priceOn(prices, lot.date);
  const shares = lot.amount / buyPrice;
  const price = lot.sold?.price ?? prices[prices.length - 1].price;
  const value = shares * price;
  const profit = value - lot.amount;
  return { buyPrice, shares, price, value, profit, percent: (profit / lot.amount) * 100 };
}

// sells a part (0..1] of a lot. A part sale splits it: the rest keeps the id and stays open,
// the sold part is a new lot. The money paid is split the same way, so the buy price does not change.
export function sellLot(lot: Lot, part: number, sold: Sold, newId: string): Lot[] {
  if (part >= 1) return [{ ...lot, sold }];
  const split = (n: number, scale: number) => {
    const out = Math.round(n * part * scale) / scale;
    return [Math.round((n - out) * 100) / 100, out];
  };
  const [kept, amount] = split(lot.amount, 100);
  // the money taken from the bank is split too; VND has no cents
  const [keptPaid, paid] = lot.paid === undefined ? [] : split(lot.paid, lot.market === 'hose' ? 1 : 100);
  return [{ ...lot, amount: kept, paid: keptPaid }, { ...lot, id: newId, amount, paid, sold }];
}

// one stock code. Only what is still held counts: buys (the remaining shares of each), cost and profit.
// marks: every buy and sale, for the chart. A part sale splits a lot, so pieces with the same day,
// price and account are one buy.
export function historyOf(lots: Lot[], prices: Price[]) {
  const buys = new Map<string, { ids: string[]; date: string; price: number; shares: number; amount: number; open: Lot }>();
  const marks: { date: string; price: number; sell?: boolean }[] = [];
  let held = 0, cost = 0, profit = 0;
  for (const lot of lots) {
    const r = resultOf(lot, prices);
    marks.push({ date: lot.date, price: r.buyPrice });
    if (lot.sold) {
      marks.push({ date: lot.sold.date, price: lot.sold.price, sell: true });
      continue;
    }
    const key = `${lot.date}|${r.buyPrice}|${lot.accountId}`;
    const buy = buys.get(key) ?? { ids: [], date: lot.date, price: r.buyPrice, shares: 0, amount: 0, open: lot };
    buys.set(key, buy);
    buy.ids.push(lot.id);
    buy.shares += r.shares;
    buy.amount += lot.amount;
    held += r.shares;
    cost += lot.amount;
    profit += r.profit;
  }
  return { buys: [...buys.values()], marks, held, cost, profit, percent: cost ? (profit / cost) * 100 : 0 };
}

// the money stocks moved in one bank account: buys are negative, sales positive. Read from the lots,
// not copied into the account, so deleting a lot gives the money back.
type Trade = { key: string; date: string; amount: number; symbol: string; category?: Category; note?: string }; // category, note: an expense
export function tradesOf(lots: (Lot | Rsu | Expense | TrustEntry)[], accountId: string) {
  return lots.flatMap((l): Trade[] => 'kind' in l ? (l.accountId === accountId && l.kind !== 'nav' ? [{ key: l.id, date: l.date, amount: l.kind === 'buy' ? -l.amount : l.amount, symbol: l.symbol }] : []) : 'category' in l ? (l.accountId === accountId ? [{ key: l.id, date: l.date, amount: -l.amount, symbol: '', category: l.category, note: l.note }] : []) : [
    ...('paid' in l && l.accountId === accountId && l.paid ? [{ key: `${l.id}-buy`, date: l.date, amount: -l.paid, symbol: l.symbol }] : []),
    ...(l.sold?.accountId === accountId && l.sold.received ? [{ key: `${l.id}-sell`, date: l.sold.date, amount: l.sold.received, symbol: l.symbol }] : []),
  ]);
}

export type StockRow = [symbol: string, name: string];

// one list for all markets, best first: the exact symbol, a name starting with that word ("Sea Limited"),
// symbols starting with the text, a whole word of the name, the start of a word, then anywhere
export function searchStocks<T extends [symbol: string, name: string, ...rest: unknown[]]>(rows: T[], q: string, limit = 50): T[] {
  // without accents on both sides, so "giao duc" finds "Giáo Dục"
  const needle = plain(q.trim());
  const rank = (s: string, words: string) => {
    if (s === needle) return 0;
    if (words.startsWith(` ${needle} `)) return 1;
    if (s.startsWith(needle)) return 2;
    return words.includes(` ${needle} `) ? 3 : words.includes(` ${needle}`) ? 4 : 5;
  };
  // ranked once per row, not on every comparison: there are thousands of rows
  return rows
    .flatMap(row => {
      const s = plain(row[0]);
      const name = plain(row[1]);
      return `${s} ${name}`.includes(needle) ? [{ row, rank: rank(s, ` ${name} `) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(x => x.row);
}

export const stockMoney = (n: number, market: Market) =>
  market === 'hose'
    ? formatMoney(Math.round(n), 'vn')
    : `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

// RSU: shares given by the company, no money paid. date: the vest day, the shares are locked before it.
// price: per share on the vest day; not set (old entries, or left as suggested) means that day's price from the API
// grant: set on every entry of a grant (date: the grant day). An entry of it with no price is unvested; the
// user vests any number of them (vestRsu). years, every: only on grants saved with a schedule, which have
// one unvested entry per planned batch
export interface Grant { id: string; date: string; shares: number; years?: number; every?: number }
export interface Rsu { id: string; market: Market; symbol: string; shares: number; date: string; price?: number; sold?: Sold; grant?: Grant; noDeduct?: boolean }
// 'mom-' is the old sub app name: kept, users already have data under this key
export const RSU_KEY = 'mom-rsu';

export function loadRsus(): Rsu[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RSU_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export const vestPriceOf = (rsu: Rsu, prices: Price[]) => rsu.price ?? priceOn(prices, rsu.date);

export const isPending = (rsu: Rsu) => !!rsu.grant && rsu.price === undefined;
export const isVested = (rsu: Rsu, today: string) => rsu.date <= today && !isPending(rsu);

// moves `shares` from unvested into vested, taken from the oldest grant first (the user does not pick one):
// one vested entry per grant it takes from. Only grants given by `date` can vest
export function vestRsu(list: Rsu[], shares: number, date: string, price: number, newId: () => string): Rsu[] {
  const pending = list.filter(r => r.grant && r.grant.date <= date && isPending(r))
    .sort((a, b) => a.grant!.date.localeCompare(b.grant!.date) || a.date.localeCompare(b.date));
  let left = shares;
  const taken = new Map<string, number>();
  const vested = new Map<string, Rsu>();
  for (const r of pending) {
    const n = Math.min(left, r.shares);
    if (!n) break;
    left -= n;
    taken.set(r.id, n);
    const { market, symbol, grant } = r;
    const entry = vested.get(grant!.id);
    vested.set(grant!.id, entry ? { ...entry, shares: entry.shares + n } : { id: newId(), market, symbol, grant, shares: n, date, price });
  }
  return [
    ...list.flatMap(r => {
      const n = taken.get(r.id);
      return !n ? [r] : r.shares > n ? [{ ...r, shares: r.shares - n }] : [];
    }),
    ...vested.values(),
  ];
}

// sells a part (0..1] of a vested grant; like sellLot, the rest keeps the id and stays open
export function sellRsu(rsu: Rsu, part: number, sold: Sold, newId: string): Rsu[] {
  if (part >= 1) return [{ ...rsu, sold }];
  const out = Math.round(rsu.shares * part * 10_000) / 10_000;
  return [{ ...rsu, shares: Math.round((rsu.shares - out) * 10_000) / 10_000 }, { ...rsu, id: newId, shares: out, sold }];
}

// sells shares out of all the open grants of one stock vested by the sale date, oldest vest first.
// The money received is split by shares; the last piece takes the rounding remainder.
export function sellRsus(list: Rsu[], market: Market, symbol: string, shares: number, sold: Sold, newId: () => string): Rsu[] {
  const pool = list
    .filter(r => !r.sold && r.market === market && r.symbol === symbol && isVested(r, sold.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const scale = market === 'hose' ? 1 : 100; // VND has no cents
  let left = shares;
  let money = sold.received;
  const out = new Map<string, Rsu[]>();
  for (const r of pool) {
    if (left < 0.0001) break;
    const take = left >= r.shares - 0.0001 ? r.shares : left;
    left -= take;
    const last = left < 0.0001;
    const received = money === undefined ? undefined
      : last ? Math.round(money * scale) / scale
      : Math.round((sold.received! * take / shares) * scale) / scale;
    if (money !== undefined) money -= received!;
    out.set(r.id, sellRsu(r, take / r.shares, { ...sold, received }, newId()));
  }
  return list.flatMap(r => out.get(r.id) ?? [r]);
}

// everything that can move bank money: bought lots and sold RSUs
// everything that moves money in or out of bank accounts
export const loadHoldings = () => [...loadLots(), ...loadRsus(), ...loadExpenses(), ...loadTrusts()];
