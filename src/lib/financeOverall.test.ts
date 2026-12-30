import { describe, expect, it } from 'vitest';
import type { BankAccount } from './financeBank';
import { DEFAULT_RATES, exchange, overallOf, type Data } from './financeOverall';

const rates = { id: 'rates', sgd: 20_000, usd: 26_000 };
const account: BankAccount = {
  id: 'a', bankId: 'dbs', name: 'Main',
  deposits: [{ id: 'd', date: '2026-01-01', amount: 2000 }],
  savings: [{ id: 's', date: '2026-10-01', amount: 1000, rate: 6, months: 6 }],
  incomes: [{ id: 'i', every: 'month', day: 28, from: '2026-12-28', amount: 5000 }],
  interest: { id: 'r', every: 'month', day: 1, from: '2026-12-01', rate: 1.2 },
};

describe('overallOf', () => {
  const data: Data = {
    accounts: [account],
    lots: [{ id: 'l', market: 'nyse', symbol: 'SE', amount: 100, price: 50, date: '2026-01-01' }],
    rsus: [
      { id: 'v', market: 'nyse', symbol: 'SE', shares: 1, price: 120, date: '2026-01-01' },
      { id: 'sold', market: 'nyse', symbol: 'SE', shares: 1, price: 120, date: '2026-06-01', sold: { date: '2026-07-01', price: 90 } },
      { id: 'old', market: 'nyse', symbol: 'SE', shares: 5, price: 120, date: '2025-06-01', sold: { date: '2026-07-01', price: 90 } },
      { id: 'u', market: 'nyse', symbol: 'SE', shares: 12, date: '2027-03-01' },
      { id: 'far', market: 'nyse', symbol: 'SE', shares: 1, date: '2028-06-01' },
    ],
    prices: { 'nyse:SE': 100 },
  };
  const o = overallOf(data, rates, '2026-12-29', 'sgd');

  it('adds only money already owned', () => {
    expect(o.assets).toEqual({ bank: 1000, saving: 1000, stock: 260, rsu: 130 });
    expect(o.total).toBe(2390);
    expect(o.locked).toBe(1690);
  });

  it('breaks every number into lines that add up to it', () => {
    expect(o.lines.map(l => [l.part, l.name, l.amount])).toEqual([
      ['bank', 'Main', 1000], ['salary', 'Main', 5000], ['interest', 'Main', 1], ['saving', 'Main', 1000],
      ['savingInterest', 'Main', 2.5], ['stock', 'SE', 260], ['rsu', 'SE', 130], ['vest', 'SE', 58.5],
    ]);
  });

  it('tells the currency of every asset, for the original view', () => {
    expect(o.lines.filter(l => ['bank', 'saving', 'stock', 'rsu'].includes(l.part)).map(l => [l.part, l.currency])).toEqual([['bank', 'sgd'], ['saving', 'sgd'], ['stock', 'usd'], ['rsu', 'usd']]);
  });

  it('keeps spending lines per category and currency', () => {
    const expenses = [
      { id: '1', date: '2026-12-01', accountId: 'a', region: 'sg' as const, category: 'food' as const, amount: 10 },
      { id: '2', date: '2026-12-02', accountId: 'b', region: 'vn' as const, category: 'food' as const, amount: 40_000 },
    ];
    const spent = overallOf({ ...data, expenses }, rates, '2026-12-29', 'sgd').lines.filter(l => l.part === 'spending');
    expect(spent.map(l => [l.name, l.currency, l.amount])).toEqual([['food', 'sgd', 10], ['food', 'vnd', 2]]);
  });

  it('counts fixed income, interest and only what was sold by default', () => {
    // RSU sold in the last 12 months: 6 shares x 90 USD = 702 SGD
    expect(o.income).toEqual({ salary: 5000, interest: 1, savingInterest: 2.5, vest: 58.5, gain: 0 });
    expect(o.perMonth).toBe(5062);
    expect(o.perYear).toBe(60744);
  });

  it('adds unsold stock profit and unsold RSUs when asked', () => {
    const all = overallOf(data, rates, '2026-12-29', 'sgd', true);
    expect([all.income.vest, all.income.gain]).toEqual([71.5, 130 / 12]);
    expect(all.perYear).toBeCloseTo(61030);
    expect(all.total).toBe(o.total);
    // sold and held are told apart, even for one stock
    expect(all.lines.filter(l => l.part === 'vest').map(l => [l.sold, l.amount])).toEqual([[false, 13], [true, 58.5]]);
    expect(all.lines.find(l => l.part === 'gain')?.sold).toBe(false);
  });

  it('lists what comes in the next 12 months, soonest first', () => {
    expect(o.events.slice(0, 5).map(e => [e.kind, e.date])).toEqual([
      ['interest', '2027-01-01'], ['salary', '2027-01-28'], ['interest', '2027-02-01'], ['salary', '2027-02-28'], ['interest', '2027-03-01'],
    ]);
    expect(o.events.filter(e => e.kind === 'vest').map(e => e.date)).toEqual(['2027-03-01']);
    expect(o.events.filter(e => e.kind === 'saving').map(e => e.date)).toEqual(['2027-04-01']);
  });

  it('repeats fixed income and interest every month, a daily rule once a month', () => {
    const dates = (kind: string) => o.events.filter(e => e.kind === kind).map(e => e.date);
    expect([dates('salary').length, dates('salary').at(-1)]).toEqual([12, '2027-12-28']);
    const daily = overallOf({ ...data, accounts: [{ ...account, interest: { ...account.interest!, every: 'day' } }] }, rates, '2026-12-29', 'sgd');
    const paid = daily.events.filter(e => e.kind === 'interest').map(e => e.date);
    expect([paid.length, paid[0], paid[1]]).toEqual([12, '2026-12-30', '2027-01-01']);
  });

  it('counts stock profit: sold in full, held over a year as a yearly average, a loss takes away', () => {
    const lot = { market: 'nyse' as const, amount: 100, price: 100 };
    const gain = (l: { date: string; symbol: string; sold?: { date: string; price: number } }) =>
      overallOf({ accounts: [], lots: [{ ...lot, id: 'x', ...l }], rsus: [], prices: { 'nyse:UP': 200, 'nyse:DOWN': 50 } }, rates, '2026-12-29', 'usd', true).perYear;
    expect(gain({ symbol: 'UP', date: '2024-12-29' })).toBeCloseTo(50);
    expect(gain({ symbol: 'DOWN', date: '2026-12-01' })).toBeCloseTo(-50);
    expect(gain({ symbol: 'UP', date: '2020-01-01', sold: { date: '2026-03-01', price: 300 } })).toBeCloseTo(200);
    expect(gain({ symbol: 'UP', date: '2020-01-01', sold: { date: '2025-03-01', price: 300 } })).toBe(0);
  });

  it('converts through VND', () => {
    expect(exchange(10, 'usd', 'sgd', rates)).toBe(13);
    expect(exchange(2, 'sgd', 'vnd', rates)).toBe(40_000);
  });
});

describe('spending', () => {
  const e = { accountId: 'a', region: 'sg' as const, category: 'food' as const };
  const spent = (expenses: { id: string; date: string; amount: number }[]) =>
    overallOf({ accounts: [], lots: [], rsus: [], prices: {}, expenses: expenses.map(x => ({ ...e, ...x })) }, DEFAULT_RATES, '2026-12-29', 'sgd').spentPerMonth;

  it('is the average month since the first expense, at most 12', () => {
    expect(spent([])).toBe(0);
    expect(spent([{ id: '1', date: '2026-12-01', amount: 100 }])).toBe(100);
    expect(spent([{ id: '1', date: '2026-10-05', amount: 100 }, { id: '2', date: '2026-12-01', amount: 200 }])).toBe(100);
    expect(spent([{ id: '1', date: '2026-01-05', amount: 120 }, { id: '2', date: '2025-12-30', amount: 999 }])).toBe(10);
  });
});
