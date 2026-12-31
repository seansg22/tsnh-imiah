import { describe, expect, it, vi } from 'vitest';
import { BANKS } from '../data/banks';
import { balanceSeries, balance, interestForDays, loadAccounts, parseAmount, parseRate, splitAmount, parseInterest, openSavings, interestOf, maturityOf, searchBanks, updateBalance, closeMatured, convert, transfer } from './financeBank';

describe('finance bank', () => {
  it('sums deposits without float drift', () => {
    const deposits = [0.1, 0.2].map((amount, i) => ({ id: String(i), date: '2026-12-29', amount }));
    expect(balance({ id: 'a', bankId: 'sg-dbs', name: 'x', deposits, savings: [] })).toBe(0.3);
    expect(balance({ id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [], savings: [] })).toBe(0);
  });

  it('reads only clear amounts', () => {
    expect(parseAmount('1.000.000', 'vn')).toBe(1000000);
    expect(parseAmount('500000', 'vn')).toBe(500000);
    expect(parseAmount('1,234.50', 'sg')).toBe(1234.5);
    for (const bad of ['', '0', '-5', '1.5', 'abc']) expect(parseAmount(bad, 'vn')).toBeNull();
    for (const bad of ['12,50', '1.234', '-1']) expect(parseAmount(bad, 'sg')).toBeNull();
  });

  it('loads accounts saved before notes and savings existed', () => {
    const old = { id: 'd1', date: '2026-12-01', amount: 5 };
    const withNote = { ...old, id: 'd2', note: 'gift' };
    const saved = [{ id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [old, withNote] }, { id: 'b', bankId: 'sg-dbs', name: 'empty' }];
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
    expect(loadAccounts().map(a => [a.deposits, a.savings])).toEqual([[[old, withNote], []], [[], []]]);
    vi.unstubAllGlobals();
  });

  it('splits into parts that add up exactly', () => {
    expect(splitAmount(100_000_000, 3, 'vn')).toEqual([33333334, 33333333, 33333333]);
    expect(splitAmount(100, 3, 'sg')).toEqual([33.34, 33.33, 33.33]);
    for (const bad of [0, -1, 1.5, 51, NaN]) expect(splitAmount(1000, bad, 'vn')).toBeNull();
    expect(splitAmount(2, 3, 'vn')).toBeNull();
    expect(parseRate('5,5')).toBe(5.5);
    for (const bad of ['', '0', '101', 'abc']) expect(parseRate(bad)).toBeNull();
  });

  it('takes money moved to saving out of the balance', () => {
    const entry = (amount: number) => ({ id: String(amount), date: '2026-12-29', amount });
    const account = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [entry(100)], savings: [30.1, 30.2].map(n => ({ ...entry(n), rate: 5, months: 6 })) };
    expect(balance(account)).toBe(39.7);
  });

  it('estimates the end date and interest of a saving', () => {
    const s = { id: 's', date: '2026-01-31', amount: 10, rate: 12, months: 1 };
    expect(maturityOf(s)).toBe('2026-02-28');
    expect(maturityOf({ ...s, date: '2026-12-29', months: 18 })).toBe('2028-06-29');
    expect(interestOf(s, 'sg')).toBe(0.09); // 28 days
    expect(interestOf({ ...s, amount: 50_000_000, rate: 5.5, months: 6 }, 'vn')).toBe(1_363_699); // 181 days
    // the bank's own figure: 245 days
    expect(interestOf({ ...s, date: '2026-05-28', amount: 30_000_000, rate: 7, months: 8 }, 'vn')).toBe(1_409_589);
  });

  it('gives the money and the interest back when a saving is closed early', () => {
    const s = { id: 's', date: '2026-12-29', amount: 40, rate: 5, months: 6 };
    const account = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [{ id: 'd', date: '2026-12-01', amount: 100 }], savings: [s, { ...s, id: 't', amount: 10, closed: { date: '2026-12-30', interest: 0.25 } }] };
    expect(balance(account)).toBe(60.25);
    // the bank kept 1 of the 10
    expect(balance({ ...account, savings: [s, { ...account.savings[1], closed: { date: '2026-12-30', interest: 0.25, amount: 9 } }] })).toBe(59.25);
    expect(openSavings(account)).toEqual([s]);
    expect(parseInterest('0', 'vn')).toBe(0);
    expect(parseInterest('', 'sg')).toBe(0);
    expect(parseInterest('1,5', 'sg')).toBeNull();
  });

  it('keeps the difference when a balance is typed, also on an account with old auto add rules', () => {
    const old = { id: 'a', bankId: 'sg-dbs', name: 'x', savings: [], deposits: [{ id: 'auto-i-2026-01-31', date: '2026-01-31', amount: 100.1, kind: 'income' as const }], incomes: [{ id: 'i' }], interest: { id: 'r' } };
    expect(balance(old)).toBe(100.1);
    const next = updateBalance(old, 80.3, '2026-02-01', [{ amount: -0.2 }]);
    expect(next.deposits.map(d => [d.kind, d.amount])).toEqual([['income', 100.1], ['adjust', -19.6]]);
    expect(balance(next, [{ amount: -0.2 }])).toBe(80.3);
    expect(updateBalance({ ...old, deposits: [] }, 0, '2026-02-01').deposits[0].amount).toBe(0);
  });

  it('keeps one typed balance a day, the last one', () => {
    const a = { id: 'a', bankId: 'sg-dbs', name: 'x', savings: [], deposits: [{ id: 'old', date: '2026-01-31', amount: 100, kind: 'adjust' as const }, { id: 'x', date: '2026-02-01', amount: 5, kind: 'adjust' as const }, { id: 'y', date: '2026-02-01', amount: 5, kind: 'adjust' as const }, { id: 't', date: '2026-02-01', amount: -10, kind: 'transfer' as const }] };
    const next = updateBalance(a, 80, '2026-02-01');
    expect(next.deposits.map(d => [d.id, d.amount])).toEqual([['old', 100], ['t', -10], ['x', -10]]);
    expect(balance(next)).toBe(80);
  });

  it('pays a matured saving back into the account once', () => {
    const s = { id: 's', date: '2026-01-01', amount: 10_000, rate: 5, months: 6 };
    const a = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [{ id: 'd', date: '2026-01-01', amount: 10_000 }], savings: [s] };
    const paid = closeMatured(a, 's', 'sg');
    expect(paid.savings[0].closed).toEqual({ date: '2026-07-01', interest: 247.95 });
    expect(balance(paid)).toBe(10_247.95);
    expect(closeMatured(paid, 's', 'sg')).toEqual(paid);
  });

  it('searches without accents', () => {
    expect(searchBanks('a chau').map(b => b.id)).toContain('vn-acb');
    expect(searchBanks('DBS').map(b => b.id)).toEqual(['sg-dbs', 'vn-dbs']);
  });

  it('has unique ids and every logo file', () => {
    expect(new Set(BANKS.map(b => b.id)).size).toBe(BANKS.length);
    const files = Object.keys(import.meta.glob('/public/banks/*.png'));
    for (const b of BANKS) if (b.logo) expect(files).toContain(`/public${b.logo}`);
  });
});

it('adds the money stocks moved to the balance', () => {
  const a = { id: 'a', bankId: 'dbs', name: 'x', savings: [], deposits: [{ id: '1', date: '2026-01-01', amount: 100.1 }] };
  expect(balance(a)).toBe(100.1);
  expect(balance(a, [{ amount: -50.2 }, { amount: 0.3 }])).toBe(50.2);
});

it('takes only deducted savings out of the balance', () => {
  const old = { id: 'o', date: '2026-12-01', amount: 30, rate: 5, months: 6 }; // saved before noDeduct existed
  const outside = { ...old, id: 'n', amount: 50, noDeduct: true };
  const a = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [{ id: 'd', date: '2026-12-01', amount: 100 }], savings: [old, outside] };
  expect(balance(a)).toBe(70);
  // closing still pays the money into the account
  expect(balance({ ...a, savings: [{ ...outside, closed: { date: '2026-12-29', interest: 1 } }] })).toBe(151);
});

it('can close a saving without paying into the account', () => {
  const s = { id: 's', date: '2026-12-01', amount: 30, rate: 5, months: 6 };
  const a = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [{ id: 'd', date: '2026-12-01', amount: 100 }] };
  const closed = { date: '2026-12-29', interest: 1 };
  expect(balance({ ...a, savings: [{ ...s, closed }] })).toBe(101); // old closes have no noCredit: paid in
  expect(balance({ ...a, savings: [{ ...s, closed: { ...closed, noCredit: true } }] })).toBe(70);
});

it('works out early close interest from a yearly rate and the days held', () => {
  expect(interestForDays(36_500_000, 1, '2026-01-01', '2026-01-11', 'vn')).toBe(10_000);
  expect(interestForDays(1000, 3.65, '2026-01-01', '2026-01-02', 'sg')).toBe(0.1);
  expect(interestForDays(1000, 5, '2026-01-02', '2026-01-01', 'sg')).toBe(0);
});

describe('transfer', () => {
  it('converts only between regions', () => {
    expect(convert(100, 'sg', 'sg', 0)).toBe(100);
    expect(convert(100.5, 'sg', 'vn', 19500)).toBe(1959750);
    expect(convert(1000000, 'vn', 'sg', 19500)).toBe(51.28);
  });

  it('takes from one account and adds to the other', () => {
    const account = (id: string) => ({ id, bankId: 'sg-dbs', name: id, deposits: [{ id: `${id}-d`, date: '2026-01-01', amount: 100 }], savings: [] });
    const [a, b, c] = transfer([account('a'), account('b'), account('c')], 'a', 'b', 40, 780000, '2026-02-01');
    expect(balance(a)).toBe(60);
    expect(balance(b)).toBe(780100);
    expect(balance(c)).toBe(100);
    // an unknown destination: money sent outside the app
    expect(balance(transfer([account('a')], 'a', 'other', 40, 40, '2026-02-01')[0])).toBe(60);
  });
});

describe('balanceSeries', () => {
  it('adds up the moves by day and runs to today', () => {
    const moves = [{ date: '2026-03-01', amount: -0.2 }, { date: '2026-01-01', amount: 0.1 }, { date: '2026-03-01', amount: 0.5 }, { date: '2027-01-01', amount: 1 }];
    expect(balanceSeries(moves, '2026-04-01')).toEqual([
      { date: '2026-01-01', value: 0.1 }, { date: '2026-03-01', value: 0.4 }, { date: '2026-04-01', value: 1.4 },
    ]);
    expect(balanceSeries([], '2026-04-01')).toEqual([]);
  });
});
