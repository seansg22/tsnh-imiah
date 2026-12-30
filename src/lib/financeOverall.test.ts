import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BankAccount } from './financeBank';
import { assetsAt, exchange, loadRates, overallOf, stocksInVnd, type Data } from './financeOverall';

const rates = { id: 'rates', sgd: 20_000, usd: 26_000 };
const account: BankAccount = {
  id: 'a', bankId: 'dbs', name: 'Main',
  deposits: [
    { id: 'd', date: '2026-01-01', amount: 2000 },
    { id: 'first', date: '2026-10-29', amount: 0, kind: 'adjust' },
    { id: 'last', date: '2026-12-29', amount: 200, kind: 'adjust' },
  ],
  savings: [{ id: 's', date: '2026-10-01', amount: 1000, rate: 6, months: 6 }],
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
    expect(o.assets).toEqual({ bank: 1200, saving: 1000, stock: 260, rsu: 130, trust: 0 });
    expect(o.total).toBe(2590);
  });

  it('breaks every number into lines that add up to it', () => {
    expect(o.lines.map(l => [l.part, l.name, l.amount])).toEqual([
      ['bank', 'Main', 1200], ['change', 'Main', 200 / ((61 * 12) / 365)], ['saving', 'Main', 1000],
      ['savingInterest', 'Main', 2.5], ['stock', 'SE', 260], ['rsu', 'SE', 130], ['vest', 'SE', 58.5],
    ]);
  });

  it('tells the currency of every asset, for the original view', () => {
    expect(o.lines.filter(l => ['bank', 'saving', 'stock', 'rsu'].includes(l.part)).map(l => [l.part, l.currency])).toEqual([['bank', 'sgd'], ['saving', 'sgd'], ['stock', 'usd'], ['rsu', 'usd']]);
  });

  it('counts the balance change, saving interest and only what was sold by default', () => {
    // RSU sold in the last 12 months: 6 shares x 90 USD = 702 SGD; a vest alone adds nothing
    expect(o.income).toEqual({ change: 200 / ((61 * 12) / 365), savingInterest: 2.5, vest: 58.5, gain: 0, trustGain: 0 });
    expect(o.perMonth).toBeCloseTo(160.7, 1);
    expect(o.perYear).toBeCloseTo(o.perMonth * 12);
  });

  it('counts balance changes after the first update, over at least a month, at most about a year', () => {
    const change = (checks: [string, number][]) => overallOf({ accounts: [{ ...account, savings: [], deposits: checks.map(([date, amount], i) => ({ id: String(i), date, amount, kind: 'adjust' as const })) }], lots: [], rsus: [], prices: {} }, rates, '2026-12-29', 'sgd').income.change;
    expect(change([])).toBe(0);
    expect(change([['2026-12-29', 10000]])).toBe(0); // the starting point
    expect(change([['2026-12-29', 10000], ['2026-12-29', -500]])).toBe(0); // a typo fixed the same day
    expect(change([['2026-12-20', 0], ['2026-12-29', 300]])).toBe(300);
    expect(change([['2024-01-01', 0], ['2025-12-29', 999], ['2026-12-29', 1200]])).toBe(100);
  });

  it('counts old logged expenses inside the balance change', () => {
    const e = { region: 'sg' as const, category: 'food' as const };
    const change = (expenses: { id: string; date: string; accountId: string; amount: number }[]) => overallOf({
      accounts: [{ ...account, savings: [], deposits: [{ id: '1', date: '2026-11-29', amount: 10_000, kind: 'adjust' }, { id: '2', date: '2026-12-29', amount: 5000, kind: 'adjust' }] }],
      lots: [], rsus: [], prices: {}, expenses: expenses.map(x => ({ ...e, ...x })),
    }, rates, '2026-12-29', 'sgd').income.change;
    expect(change([])).toBe(5000);
    // only this account, after the first update, up to the last one
    expect(change([
      { id: 'a', date: '2026-12-01', accountId: 'a', amount: 3000 },
      { id: 'b', date: '2026-11-29', accountId: 'a', amount: 1 },
      { id: 'c', date: '2026-12-01', accountId: 'other', amount: 1 },
    ])).toBe(2000);
  });

  it('adds unsold stock profit when asked, RSU stays the same', () => {
    const all = overallOf(data, rates, '2026-12-29', 'sgd', true);
    expect([all.income.vest, all.income.gain]).toEqual([58.5, 130 / 12]);
    expect(all.perYear).toBeCloseTo(o.perYear + (130 / 12) * 12);
    expect(all.total).toBe(o.total);
    expect(all.lines.filter(l => l.part === 'vest').map(l => [l.sold, l.amount])).toEqual([[true, 58.5]]);
    expect(all.lines.find(l => l.part === 'gain')?.sold).toBe(false);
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

describe('assetsAt', () => {
  const rates = { id: 'rates', sgd: 20_000, usd: 26_000 };
  const data = {
    accounts: [{ id: 'a', bankId: 'sg-dbs', name: 'A', deposits: [{ id: 'd', date: '2026-01-01', amount: 100 }], savings: [{ id: 's', date: '2026-02-01', amount: 40, rate: 10, months: 6, closed: { date: '2026-04-01', interest: 2 } }] }],
    lots: [{ id: 'l', market: 'nyse' as const, symbol: 'SE', amount: 50, price: 10, date: '2026-03-01', sold: { date: '2026-05-01', price: 20 } }],
    rsus: [],
  };
  const at = (date: string) => assetsAt(data, date, rates, 'sgd', () => 10);

  it('counts only what had happened by that day', () => {
    expect(at('2025-12-31')).toBe(0);
    expect(at('2026-02-15')).toBe(100); // 60 in the account and 40 in saving
    expect(at('2026-03-15')).toBe(100 + 50 * 1.3); // the stock is held, 1 USD = 1.3 SGD
    expect(at('2026-06-01')).toBe(102); // saving closed with interest, stock sold to outside the app
  });
});

describe('unit trust', () => {
  const trusts = [
    { id: '1', kind: 'buy' as const, symbol: 'AB', region: 'sg' as const, date: '2025-12-01', units: 100, amount: 1000 },
    { id: '2', kind: 'sell' as const, symbol: 'AB', region: 'sg' as const, date: '2026-01-01', units: 50, amount: 600 },
  ];

  it('is its own part of assets and income', () => {
    const o = overallOf({ accounts: [], lots: [], rsus: [], trusts, prices: {} }, { id: 'rates', sgd: 20_000, usd: 26_000 }, '2026-02-01', 'sgd', true);
    expect([o.assets.trust, o.total, o.income.trustGain * 12]).toEqual([600, 600, 200]);
  });
});

describe('stocksInVnd', () => {
  it('adds the markets up in VND, leaving sold lots out from their sale day', () => {
    const lots = [
      { id: '1', market: 'hose' as const, symbol: 'VCB', amount: 100_000, price: 10_000, date: '2026-01-01' },
      { id: '2', market: 'nyse' as const, symbol: 'KO', amount: 100, price: 10, date: '2026-01-01', sold: { date: '2026-01-02', price: 12 } },
    ];
    const day = (date: string, price: number) => ({ date, price });
    const s = stocksInVnd(lots, {
      'hose:VCB': [day('2026-01-01', 10_000), day('2026-01-02', 11_000)],
      'nyse:KO': [day('2026-01-01', 10), day('2026-01-02', 12)],
    }, { id: 'rates', sgd: 20_000, usd: 26_000 });
    expect(s.points.map(p => p.value)).toEqual([2_700_000, 110_000]);
    expect([s.value, s.cost]).toEqual([110_000, 100_000]);
  });
});

describe('loadRates', () => {
  const stub = (data: Record<string, unknown>) => vi.stubGlobal('localStorage', { getItem: (k: string) => (k in data ? JSON.stringify(data[k]) : null) });
  const typed = { 'mom-rates': [{ id: 'rates', sgd: 19_000, usd: 25_000 }] };
  const close = (price: number) => ({ at: 0, bars: [{ date: '2026-12-30', price }] });
  afterEach(() => vi.unstubAllGlobals());

  it('uses the typed rates of older versions until the API has answered', () => {
    stub(typed);
    expect(loadRates()).toMatchObject({ sgd: 19_000, usd: 25_000 });
  });

  it('uses the cached API rates over the typed ones, even when a day old', () => {
    stub({ ...typed, 'view:price:forex:USDVND': close(26_000), 'view:price:forex:USDSGD': close(1.3) });
    expect(loadRates()).toMatchObject({ sgd: 20_000, usd: 26_000 });
  });
});
