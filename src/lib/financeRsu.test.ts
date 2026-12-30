import { describe, expect, it } from 'vitest';
import { grantBatches, isVested, rsuHistory, sellRsu, sellRsus, tradesOf, undoSales, type Rsu } from './financeStock';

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
  const batches = grantBatches(grant, 'nyse', 'SE');
  const old: Rsu = { id: 'o', market: 'nyse', symbol: 'SE', shares: 5, date: '2026-01-05' };

  it('splits into whole batches that add up to the total', () => {
    expect(batches.map(r => [r.date, r.shares])).toEqual([['2026-04-30', 2], ['2026-07-31', 3], ['2026-10-31', 2], ['2027-01-31', 3]]);
    expect(grantBatches({ ...grant, shares: 2 }, 'nyse', 'SE')).toHaveLength(2);
  });

  it('a batch vests only once confirmed with a price, an old entry by date', () => {
    expect(isVested(batches[0], '2026-12-30')).toBe(false);
    expect(isVested({ ...batches[0], price: 100 }, '2026-12-30')).toBe(true);
    expect(isVested(old, '2026-12-30')).toBe(true);
  });

  it('history keeps old entries and lists every batch', () => {
    expect(rsuHistory([])).toEqual([]);
    expect(rsuHistory([old, ...batches])).toHaveLength(6); // 1 old, 4 batches, the grant itself
  });

  it('a sale takes only old and confirmed shares', () => {
    const list = [old, { ...batches[0], price: 100 }, batches[1]];
    const out = sellRsus(list, 'nyse', 'SE', 100, { date: '2026-12-30', price: 100 }, () => 'n');
    expect(out.map(r => !!r.sold)).toEqual([true, true, false]);
  });
});

describe('RSU history-only sale', () => {
  const held: Rsu = { id: 'a', market: 'nyse', symbol: 'SE', shares: 10, date: '2026-01-05' };
  const sale: Rsu = { ...held, id: 'b', shares: 4, date: '2026-02-01', sold: { date: '2026-02-01', price: 100 }, noDeduct: true };
  const real: Rsu = { ...held, id: 'c', sold: { date: '2026-03-01', price: 100 } };

  it('shows the sale only, not a vest', () => {
    expect(rsuHistory([held, sale]).map(r => [r.sell, r.rsus[0].id])).toEqual([[true, 'b'], [false, 'a']]);
  });

  it('deleting it adds no shares, deleting an old sale gives them back', () => {
    expect(undoSales([held, sale, real], ['b', 'c'])).toEqual([held, { ...real, sold: undefined }]);
    expect(undoSales([], ['b'])).toEqual([]);
  });
});
