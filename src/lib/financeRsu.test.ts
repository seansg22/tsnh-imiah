import { describe, expect, it } from 'vitest';
import { isVested, sellRsu, sellRsus, tradesOf, type Rsu } from './financeStock';

const rsu: Rsu = { id: '1', market: 'nyse', symbol: 'SE', shares: 25, date: '2026-03-01' };
const sold = { date: '2026-04-01', price: 100, accountId: 'a', received: 1300 };

describe('RSU', () => {
  it('is locked before the vest day', () => {
    expect(isVested(rsu, '2026-02-28')).toBe(false);
    expect(isVested(rsu, '2026-03-01')).toBe(true);
  });

  it('splits a part sale', () => {
    expect(sellRsu(rsu, 0.4, sold, '2')).toEqual([{ ...rsu, shares: 15 }, { ...rsu, id: '2', shares: 10, sold }]);
    expect(sellRsu(rsu, 1, sold, '2')).toEqual([{ ...rsu, sold }]);
  });

  it('adds only the sale to the bank account', () => {
    expect(tradesOf([rsu, { ...rsu, sold }], 'a').map(x => x.amount)).toEqual([1300]);
  });
});

describe('RSU grants', () => {
  const grant = { id: 'g', date: '2026-01-31', shares: 10, years: 1, every: 3 };
  // saved by the old schedule: one unvested entry per batch
  const batches: Rsu[] = [['2026-04-30', 2], ['2026-07-31', 3], ['2026-10-31', 2], ['2027-01-31', 3]].map(([date, shares], i) => (
    { id: `g-${i}`, market: 'nyse', symbol: 'SE', grant, date: String(date), shares: Number(shares) }));
  const old: Rsu = { id: 'o', market: 'nyse', symbol: 'SE', shares: 5, date: '2026-01-05' };

  it('a batch vests only once confirmed with a price, an old entry by date', () => {
    expect(isVested(batches[0], '2026-12-30')).toBe(false);
    expect(isVested({ ...batches[0], price: 100 }, '2026-12-30')).toBe(true);
    expect(isVested(old, '2026-12-30')).toBe(true);
  });

  it('a sale takes only old and confirmed shares', () => {
    const list = [old, { ...batches[0], price: 100 }, batches[1]];
    const out = sellRsus(list, 'nyse', 'SE', 100, { date: '2026-12-30', price: 100 }, () => 'n');
    expect(out.map(r => !!r.sold)).toEqual([true, true, false]);
  });
});
