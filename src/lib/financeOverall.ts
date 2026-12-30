import { addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { BANKS, type Region } from '../data/banks';
import { balance, interestOf, maturityOf, openSavings, total, type BankAccount } from './financeBank';
import type { Expense } from './financeExpense';
import { isPending, isVested, tradesOf, type Lot, type Market, type Rsu } from './financeStock';

export type Currency = 'vnd' | 'sgd' | 'usd';
export interface Rates { id: string; sgd: number; usd: number } // VND for 1 SGD and for 1 USD
// 'mom-' is the old sub app name: kept, users already have data under this key
export const RATES_KEY = 'mom-rates';
export const DEFAULT_RATES: Rates = { id: 'rates', sgd: 20_000, usd: 26_000 };

export function loadRates(): Rates {
  try {
    const raw = JSON.parse(localStorage.getItem(RATES_KEY) ?? '[]');
    return raw[0]?.sgd > 0 && raw[0]?.usd > 0 ? raw[0] : DEFAULT_RATES;
  } catch {
    return DEFAULT_RATES;
  }
}

export const exchange = (amount: number, from: Currency, to: Currency, r: Rates) => {
  const vnd = { vnd: 1, sgd: r.sgd, usd: r.usd };
  return from === to ? amount : (amount * vnd[from]) / vnd[to];
};

const bankCurrency = (region: Region): Currency => (region === 'vn' ? 'vnd' : 'sgd');
const marketCurrency = (market: Market): Currency => (market === 'hose' ? 'vnd' : 'usd');
export const priceKey = (x: { market: Market; symbol: string }) => `${x.market}:${x.symbol}`;

export interface MoneyEvent {
  key: string;
  date: string;
  kind: 'saving' | 'vest';
  name: string;
  amount: number; // in its own currency
  currency: Currency;
  shares?: number; // vests only: shown instead of the money
}

export type Part = 'bank' | 'saving' | 'stock' | 'rsu' | 'change' | 'savingInterest' | 'vest' | 'gain';
// one account, saving or stock inside a number. Income lines are per month. date: tells savings apart.
// sold: stock profit and RSU income only, sold ones and held ones are separate lines
export interface Line { part: Part; name: string; amount: number; date?: string; sold?: boolean; bankId?: string; currency?: Currency } // bankId: for the logo. currency: the money's own, amount is still in `to`

export interface Data { accounts: BankAccount[]; lots: Lot[]; rsus: Rsu[]; expenses?: Expense[]; prices: Record<string, number> } // prices: today's, by priceKey

// every number on the Overall page, in the currency `to`. Events keep their own currency.
// unsold: income also counts stocks and RSUs not sold yet, otherwise only sales
export function overallOf({ accounts, lots, rsus, expenses = [], prices }: Data, rates: Rates, today: string, to: Currency, unsold = false) {
  const assets = { bank: 0, saving: 0, stock: 0, rsu: 0 };
  const monthly = { change: 0, savingInterest: 0 };
  const events: MoneyEvent[] = [];
  let locked = 0, vests = 0, gains = 0;
  const lines: Line[] = [];
  // same part, name, date and sold add up: many lots of one stock are one line
  const add = (part: Part, name: string, amount: number, date?: string, sold?: boolean, bankId?: string, currency?: Currency) => {
    const same = lines.find(l => l.part === part && l.name === name && l.date === date && l.sold === sold && l.bankId === bankId && l.currency === currency);
    if (same) same.amount += amount;
    else if (amount) lines.push({ part, name, amount, date, sold, bankId, currency });
  };
  const since = format(addMonths(parseISO(today), -12), 'yyyy-MM-dd');

  for (const a of accounts) {
    const bank = BANKS.find(b => b.id === a.bankId);
    const region = bank?.region ?? 'sg';
    const currency = bankCurrency(region);
    const conv = (n: number) => exchange(n, currency, to, rates);
    const name = a.name || bank?.name || '';
    const money = balance(a, tradesOf([...lots, ...rsus, ...expenses], a.id));
    const open = openSavings(a);
    assets.bank += conv(money);
    assets.saving += conv(total(open));
    add('bank', name, conv(money), undefined, undefined, a.bankId, currency);

    // balance change: what the typed balances add to what the app already knew, per month between the
    // first check (the starting point) and the last one, looking back about 12 months
    const checks = a.deposits.filter(d => d.kind === 'adjust' && d.date <= today).sort((x, y) => x.date.localeCompare(y.date));
    if (checks.length) {
      const start = checks.filter(d => d.date <= since).at(-1)?.date ?? checks[0].date;
      const days = differenceInCalendarDays(parseISO(checks[checks.length - 1].date), parseISO(start));
      // ponytail: less than a month counts as one month, so a few days are never scaled up
      // old logged expenses lowered the app balance, so they are part of the change too
      const end = checks[checks.length - 1].date;
      const spent = expenses.filter(e => e.accountId === a.id && e.date > start && e.date <= end);
      const perMonth = conv(total(checks.filter(d => d.date > start)) - spent.reduce((s, e) => s + e.amount, 0)) / Math.max(1, (days * 12) / 365);
      monthly.change += perMonth;
      add('change', name, perMonth, undefined, undefined, a.bankId, currency);
    }
    for (const s of open) {
      const date = maturityOf(s);
      // a saving past its date earns nothing more, it waits to be closed
      add('saving', name, conv(s.amount), date, undefined, a.bankId, currency);
      if (date > today) {
        // the year gets only what the period pays (up to 12 months, no renewal assumed), a month is 1/12 of it
        const perMonth = conv((s.amount * s.rate * Math.min(s.months, 12)) / 1200) / 12;
        monthly.savingInterest += perMonth;
        add('savingInterest', name, perMonth, date, undefined, a.bankId, currency);
      }
      events.push({ key: s.id, date, kind: 'saving', name, amount: s.amount + interestOf(s, region), currency });
    }
  }

  for (const lot of lots) {
    const price = lot.sold?.price ?? prices[priceKey(lot)];
    // shares are amount / buy price; an old lot has no price, the caller fills it in
    if (!price || !lot.price) continue;
    const value = exchange((lot.amount / lot.price) * price, marketCurrency(lot.market), to, rates);
    if (!lot.sold) {
      assets.stock += value;
      add('stock', lot.symbol, value, undefined, undefined, undefined, marketCurrency(lot.market));
    }
    // income: the profit of a sale in the last 12 months. A held stock (when asked for) as a yearly
    // average once held over a year; never scaled up, a new buy would look huge
    if (lot.sold ? lot.sold.date > since : unsold) {
      const years = lot.sold ? 1 : Math.max(365, differenceInCalendarDays(parseISO(today), parseISO(lot.date))) / 365;
      const gain = (value - exchange(lot.amount, marketCurrency(lot.market), to, rates)) / years;
      gains += gain;
      add('gain', lot.symbol, gain / 12, undefined, !!lot.sold, undefined, marketCurrency(lot.market));
    }
  }

  for (const r of rsus) {
    // income: the money of a sale in the last 12 months (the shares were free). When asked for, also
    // unsold shares vested in the last 12 months, at the vest day price (without one: the caller fills it in)
    const price = r.sold ? (r.sold.date > since ? r.sold.price : 0) : unsold && r.date > since && isVested(r, today) ? (r.price ?? 0) : 0;
    if (price) {
      const got = exchange(r.shares * price, marketCurrency(r.market), to, rates);
      vests += got;
      add('vest', r.symbol, got / 12, undefined, !!r.sold, undefined, marketCurrency(r.market));
    }
    if (r.sold) continue;
    const value = r.shares * (prices[priceKey(r)] ?? 0);
    const inTo = exchange(value, marketCurrency(r.market), to, rates);
    if (isVested(r, today)) {
      assets.rsu += inTo;
      add('rsu', r.symbol, inTo, undefined, undefined, undefined, marketCurrency(r.market));
    } else {
      locked += inTo;
      events.push({ key: r.id, date: r.date, kind: 'vest', name: r.symbol, amount: value, currency: marketCurrency(r.market), shares: r.shares });
    }
  }

  const perMonth = monthly.change + monthly.savingInterest + (vests + gains) / 12;
  return {
    assets,
    total: assets.bank + assets.saving + assets.stock + assets.rsu,
    locked,
    lines,
    // by source, for one month and one year
    income: { ...monthly, vest: vests / 12, gain: gains / 12 },
    perMonth,
    perYear: perMonth * 12,
    // coming up only: a matured saving or an unconfirmed vest is handled on its own page
    events: events.filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

// total assets as they stood at the end of a past day. price: a stock's price on that day
export function assetsAt({ accounts, lots, rsus, expenses = [] }: Omit<Data, 'prices'>, date: string, rates: Rates, to: Currency, price: (x: Lot | Rsu) => number) {
  const holding = (x: Lot | Rsu) => x.date <= date && !(x.sold && x.sold.date <= date);
  let sum = 0;
  for (const a of accounts) {
    const then: BankAccount = {
      ...a,
      deposits: a.deposits.filter(d => d.date <= date),
      // a saving closed later was still open on that day
      savings: a.savings.filter(s => s.date <= date).map(s => (s.closed && s.closed.date > date ? { ...s, closed: undefined } : s)),
    };
    const money = balance(then, tradesOf([...lots, ...rsus, ...expenses], a.id).filter(x => x.date <= date)) + total(openSavings(then));
    sum += exchange(money, bankCurrency(BANKS.find(b => b.id === a.bankId)?.region ?? 'sg'), to, rates);
  }
  for (const l of lots) if (holding(l) && l.price) sum += exchange((l.amount / l.price) * price(l), marketCurrency(l.market), to, rates);
  for (const r of rsus) if (holding(r) && !isPending(r)) sum += exchange(r.shares * price(r), marketCurrency(r.market), to, rates);
  return sum;
}
