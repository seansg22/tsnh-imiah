import { addMonths, differenceInCalendarDays, differenceInCalendarMonths, endOfMonth, format, parseISO } from 'date-fns';
import { BANKS, type Region } from '../data/banks';
import { balance, interestOf, maturityOf, nextDue, openSavings, total, type BankAccount, type Schedule } from './financeBank';
import type { Category, Expense } from './financeExpense';
import { isVested, tradesOf, type Lot, type Market, type Rsu } from './financeStock';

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
  kind: 'saving' | 'salary' | 'interest' | 'vest';
  name: string;
  amount: number; // in its own currency
  currency: Currency;
}

export type Part = 'bank' | 'saving' | 'stock' | 'rsu' | 'salary' | 'interest' | 'savingInterest' | 'vest' | 'gain' | 'spending';
// one account, saving or stock inside a number. Income lines are per month. date: tells savings apart.
// sold: stock profit and RSU income only, sold ones and held ones are separate lines
export interface Line { part: Part; name: string; amount: number; date?: string; sold?: boolean; bankId?: string; currency?: Currency } // bankId: for the logo. currency: the money's own, amount is still in `to`

export interface Data { accounts: BankAccount[]; lots: Lot[]; rsus: Rsu[]; expenses?: Expense[]; prices: Record<string, number> } // prices: today's, by priceKey

// every number on the Overall page, in the currency `to`. Events keep their own currency.
// unsold: income also counts stocks and RSUs not sold yet, otherwise only sales
export function overallOf({ accounts, lots, rsus, expenses = [], prices }: Data, rates: Rates, today: string, to: Currency, unsold = false) {
  const assets = { bank: 0, saving: 0, stock: 0, rsu: 0 };
  const monthly = { salary: 0, interest: 0, savingInterest: 0 };
  const events: MoneyEvent[] = [];
  let locked = 0, vests = 0, gains = 0;
  const lines: Line[] = [];
  // same part, name, date and sold add up: many lots of one stock are one line
  const add = (part: Part, name: string, amount: number, date?: string, sold?: boolean, bankId?: string, currency?: Currency) => {
    const same = lines.find(l => l.part === part && l.name === name && l.date === date && l.sold === sold && l.bankId === bankId && l.currency === currency);
    if (same) same.amount += amount;
    else if (amount) lines.push({ part, name, amount, date, sold, bankId, currency });
  };
  const until = format(addMonths(parseISO(today), 12), 'yyyy-MM-dd');
  const since = format(addMonths(parseISO(today), -12), 'yyyy-MM-dd');

  // the pay date of a rule in each of the next 12 months. A daily or weekly one gets one entry a month
  const payDates = (r: Schedule) => {
    const dates: string[] = [];
    for (let d = nextDue(r, today); d <= until && dates.length < 12; d = nextDue(r, format(endOfMonth(parseISO(d)), 'yyyy-MM-dd'))) dates.push(d);
    return dates;
  };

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

    for (const i of a.incomes ?? []) {
      monthly.salary += conv(i.amount);
      add('salary', i.name || name, conv(i.amount), undefined, undefined, undefined, currency);
      for (const date of payDates(i)) events.push({ key: `${i.id}-${date}`, date, kind: 'salary', name: i.name || name, amount: i.amount, currency });
    }
    if (a.interest && money > 0) {
      const perMonth = (money * a.interest.rate) / 1200;
      monthly.interest += conv(perMonth);
      add('interest', name, conv(perMonth), undefined, undefined, a.bankId, currency);
      // ponytail: every month shows today's balance, no compounding; a daily or weekly rule shows a month's total
      for (const date of payDates(a.interest)) events.push({ key: `${a.interest.id}-${date}`, date, kind: 'interest', name, amount: perMonth, currency });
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
      if (date <= until) events.push({ key: s.id, date, kind: 'saving', name, amount: s.amount + interestOf(s, region), currency });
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
      if (r.date <= until) {
        events.push({ key: r.id, date: r.date, kind: 'vest', name: r.symbol, amount: value, currency: marketCurrency(r.market) });
      }
    }
  }

  // spending: the average month since the first expense, looking back at most 12 calendar months
  const firstMonth = format(addMonths(parseISO(today), -11), 'yyyy-MM');
  const recent = expenses.filter(e => e.date.slice(0, 7) >= firstMonth && e.date <= today);
  const months = recent.length ? differenceInCalendarMonths(parseISO(today), parseISO(recent.map(e => e.date).sort()[0])) + 1 : 1;
  const byCategory = new Map<Category, number>();
  for (const e of recent) {
    const currency = bankCurrency(e.region);
    const perMonth = exchange(e.amount, currency, to, rates) / months;
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + perMonth);
    add('spending', e.category, perMonth, undefined, undefined, undefined, currency);
  }
  const spending = [...byCategory].sort((a, b) => b[1] - a[1]);

  const perMonth = monthly.salary + monthly.interest + monthly.savingInterest + (vests + gains) / 12;
  return {
    assets,
    total: assets.bank + assets.saving + assets.stock + assets.rsu,
    locked,
    lines,
    // by source, for one month and one year
    income: { ...monthly, vest: vests / 12, gain: gains / 12 },
    perMonth,
    perYear: perMonth * 12,
    spending, // per month, biggest first
    spentPerMonth: spending.reduce((s, [, n]) => s + n, 0),
    events: events.sort((a, b) => a.date.localeCompare(b.date)),
  };
}
