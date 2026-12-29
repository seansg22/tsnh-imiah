import { addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { BANKS, type Region } from '../data/banks';
import { balance, interestOf, maturityOf, nextDue, openSavings, total, type BankAccount } from './momBank';
import { isVested, tradesOf, type Lot, type Market, type Rsu } from './momStock';

export type Currency = 'vnd' | 'sgd' | 'usd';
export interface Rates { id: string; sgd: number; usd: number } // VND for 1 SGD and for 1 USD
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

export type Part = 'bank' | 'saving' | 'stock' | 'rsu' | 'salary' | 'interest' | 'savingInterest' | 'vest' | 'gain';
// one account, saving or stock inside a number. Income lines are per month. date: tells savings apart.
// sold: stock profit and RSU income only, sold ones and held ones are separate lines
export interface Line { part: Part; name: string; amount: number; date?: string; sold?: boolean }

export interface Data { accounts: BankAccount[]; lots: Lot[]; rsus: Rsu[]; prices: Record<string, number> } // prices: today's, by priceKey

// every number on the Overall page, in the currency `to`. Events keep their own currency.
// unsold: income also counts stocks and RSUs not sold yet, otherwise only sales
export function overallOf({ accounts, lots, rsus, prices }: Data, rates: Rates, today: string, to: Currency, unsold = false) {
  const assets = { bank: 0, saving: 0, stock: 0, rsu: 0 };
  const monthly = { salary: 0, interest: 0, savingInterest: 0 };
  const events: MoneyEvent[] = [];
  let locked = 0, vests = 0, gains = 0;
  const lines: Line[] = [];
  // same part, name, date and sold add up: many lots of one stock are one line
  const add = (part: Part, name: string, amount: number, date?: string, sold?: boolean) => {
    const same = lines.find(l => l.part === part && l.name === name && l.date === date && l.sold === sold);
    if (same) same.amount += amount;
    else if (amount) lines.push({ part, name, amount, date, sold });
  };
  const until = format(addMonths(parseISO(today), 12), 'yyyy-MM-dd');
  const since = format(addMonths(parseISO(today), -12), 'yyyy-MM-dd');

  for (const a of accounts) {
    const bank = BANKS.find(b => b.id === a.bankId);
    const region = bank?.region ?? 'sg';
    const currency = bankCurrency(region);
    const conv = (n: number) => exchange(n, currency, to, rates);
    const name = a.name || bank?.name || '';
    const money = balance(a, tradesOf([...lots, ...rsus], a.id));
    const open = openSavings(a);
    assets.bank += conv(money);
    assets.saving += conv(total(open));
    add('bank', name, conv(money));

    for (const i of a.incomes ?? []) {
      monthly.salary += conv(i.amount);
      add('salary', i.name || name, conv(i.amount));
      events.push({ key: i.id, date: nextDue(i, today), kind: 'salary', name: i.name || name, amount: i.amount, currency });
    }
    if (a.interest && money > 0) {
      const perMonth = (money * a.interest.rate) / 1200;
      monthly.interest += conv(perMonth);
      add('interest', name, conv(perMonth));
      // ponytail: shows one month of interest, even for a daily or weekly rule
      events.push({ key: a.interest.id, date: nextDue(a.interest, today), kind: 'interest', name, amount: perMonth, currency });
    }
    for (const s of open) {
      const date = maturityOf(s);
      // a saving past its date earns nothing more, it waits to be closed
      add('saving', name, conv(s.amount), date);
      if (date > today) {
        // the year gets only what the period pays (up to 12 months, no renewal assumed), a month is 1/12 of it
        const perMonth = conv((s.amount * s.rate * Math.min(s.months, 12)) / 1200) / 12;
        monthly.savingInterest += perMonth;
        add('savingInterest', name, perMonth, date);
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
      add('stock', lot.symbol, value);
    }
    // income: the profit of a sale in the last 12 months. A held stock (when asked for) as a yearly
    // average once held over a year; never scaled up, a new buy would look huge
    if (lot.sold ? lot.sold.date > since : unsold) {
      const years = lot.sold ? 1 : Math.max(365, differenceInCalendarDays(parseISO(today), parseISO(lot.date))) / 365;
      const gain = (value - exchange(lot.amount, marketCurrency(lot.market), to, rates)) / years;
      gains += gain;
      add('gain', lot.symbol, gain / 12, undefined, !!lot.sold);
    }
  }

  for (const r of rsus) {
    // income: the money of a sale in the last 12 months (the shares were free). When asked for, also
    // unsold shares vested in the last 12 months, at the vest day price (without one: the caller fills it in)
    const price = r.sold ? (r.sold.date > since ? r.sold.price : 0) : unsold && r.date > since && isVested(r, today) ? (r.price ?? 0) : 0;
    if (price) {
      const got = exchange(r.shares * price, marketCurrency(r.market), to, rates);
      vests += got;
      add('vest', r.symbol, got / 12, undefined, !!r.sold);
    }
    if (r.sold) continue;
    const value = r.shares * (prices[priceKey(r)] ?? 0);
    const inTo = exchange(value, marketCurrency(r.market), to, rates);
    if (isVested(r, today)) {
      assets.rsu += inTo;
      add('rsu', r.symbol, inTo);
    } else {
      locked += inTo;
      if (r.date <= until) {
        events.push({ key: r.id, date: r.date, kind: 'vest', name: r.symbol, amount: value, currency: marketCurrency(r.market) });
      }
    }
  }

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
    events: events.sort((a, b) => a.date.localeCompare(b.date)),
  };
}
