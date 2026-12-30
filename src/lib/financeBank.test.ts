import { describe, expect, it, vi } from 'vitest';
import { BANKS } from '../data/banks';
import { balance, interestForDays, nextDue, loadAccounts, parseAmount, parseRate, splitAmount, parseInterest, openSavings, interestOf, maturityOf, searchBanks, postDue, keepFrom, convert, transfer } from './financeBank';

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
    expect(interestOf(s, 'sg')).toBe(0.1);
    expect(interestOf({ ...s, amount: 50_000_000, rate: 5.5, months: 6 }, 'vn')).toBe(1_375_000);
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

  it('adds income and interest when their dates come, once', () => {
    const old = { id: 'a', bankId: 'vn-acb', name: 'x', deposits: [{ id: 'd', date: '2026-01-01', amount: 36_500_000 }], savings: [] };
    expect(postDue(old, '2026-12-29', 'vn')).toBe(old);
    const income = { id: 'i', every: 'month' as const, day: 31, from: '2026-01-31', amount: 1000, name: 'salary' };
    const paid = postDue({ ...old, incomes: [income] }, '2026-04-30', 'vn');
    expect(paid.deposits.slice(1).map(d => d.date)).toEqual(['2026-02-28', '2026-03-31', '2026-04-30']);
    expect(postDue(paid, '2026-04-30', 'vn')).toBe(paid);

    const daily = { id: 'n', every: 'day' as const, day: 0, from: '2026-01-01', rate: 1 };
    // the second day earns on the first day's interest too
    expect(postDue({ ...old, interest: daily }, '2026-01-03', 'vn').deposits.slice(1).map(d => d.amount)).toEqual([1000, 1000]);
    const weekly = { ...daily, every: 'week' as const, day: 1 }; // Mondays; 2026-01-01 is a Thursday
    expect(postDue({ ...old, interest: weekly }, '2026-01-12', 'vn').deposits.slice(1).map(d => [d.date, d.amount])).toEqual([['2026-01-05', 4000], ['2026-01-12', 7001]]);
    expect(postDue({ ...old, deposits: [], interest: daily }, '2026-01-03', 'vn').deposits).toEqual([]);
  });

  it('keeps the start of an unchanged rule only', () => {
    const rule = { id: 'i', every: 'month' as const, day: 5, from: '2026-01-01', amount: 10 };
    expect(keepFrom<typeof rule & { name?: string }>({ ...rule, from: '2026-05-01', name: undefined }, rule)).toBe(rule);
    expect(keepFrom({ ...rule, from: '2026-05-01', amount: 11 }, rule).from).toBe('2026-05-01');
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

it('pays auto interest only on what stocks left in the account', () => {
  const a = { id: 'a', bankId: 'dbs', name: 'x', savings: [], deposits: [{ id: '1', date: '2026-01-01', amount: 36500 }], interest: { id: 'r', every: 'day' as const, day: 0, rate: 1, from: '2026-01-02' } };
  expect(postDue(a, '2026-01-03', 'sg').deposits[1].amount).toBe(1);
  expect(postDue(a, '2026-01-03', 'sg', [{ date: '2026-01-02', amount: -18250 }]).deposits[1].amount).toBe(0.5);
});

it('takes only deducted savings out of the balance', () => {
  const old = { id: 'o', date: '2026-12-01', amount: 30, rate: 5, months: 6 }; // saved before noDeduct existed
  const outside = { ...old, id: 'n', amount: 50, noDeduct: true };
  const a = { id: 'a', bankId: 'sg-dbs', name: 'x', deposits: [{ id: 'd', date: '2026-12-01', amount: 100 }], savings: [old, outside] };
  expect(balance(a)).toBe(70);
  // closing still pays the money into the account
  expect(balance({ ...a, savings: [{ ...outside, closed: { date: '2026-12-29', interest: 1 } }] })).toBe(151);
});

it('finds the next pay date after today and after the start', () => {
  const r = { id: 'r', every: 'month' as const, day: 31, from: '2026-01-01' };
  expect(nextDue(r, '2026-04-30')).toBe('2026-05-31');
  expect(nextDue(r, '2026-04-29')).toBe('2026-04-30'); // a short month pays on its last day
  expect(nextDue({ ...r, every: 'day', from: '2026-05-10' }, '2026-05-01')).toBe('2026-05-11');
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
