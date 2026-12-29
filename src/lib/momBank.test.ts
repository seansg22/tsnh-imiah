import { describe, expect, it, vi } from 'vitest';
import { BANKS } from '../data/banks';
import { balance, loadAccounts, parseAmount, parseRate, splitAmount, parseInterest, openSavings, interestOf, maturityOf, searchBanks } from './momBank';

describe('mom bank', () => {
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
