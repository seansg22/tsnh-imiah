import { describe, expect, it } from 'vitest';
import { isVested, sellRsu, tradesOf, type Rsu } from './financeStock';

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
