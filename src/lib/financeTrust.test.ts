import { describe, expect, it } from 'vitest';
import { fundsOf, parseUnits, type TrustEntry, inOrder } from './financeTrust';
import { tradesOf } from './financeStock';

const e = (kind: TrustEntry['kind'], date: string, units: number, amount: number, accountId?: string): TrustEntry =>
  ({ id: `${kind}-${date}`, kind, symbol: 'AB', region: 'sg', date, units, amount, accountId });

describe('unit trust', () => {
  const buys = [e('buy', '2026-01-01', 100, 1000, 'a'), e('buy', '2026-02-01', 100, 1400)];

  it('values units at the last price, against the average cost', () => {
    const [f] = fundsOf([...buys, e('nav', '2026-03-01', 0, 15)]);
    expect([f.units, f.average, f.value, f.profit, f.percent]).toEqual([200, 12, 3000, 600, 25]);
  });

  it('keeps the average cost after a withdraw', () => {
    const [f] = fundsOf([...buys, e('sell', '2026-03-01', 50, 750, 'a')]);
    expect([f.units, f.average, f.value, f.sales[0].profit]).toEqual([150, 12, 2250, 150]);
  });

  it('flags a withdraw of more than was held', () => {
    expect(fundsOf([...buys, e('sell', '2026-01-15', 150, 1500)])[0].short).toBe(true);
  });

  it('moves bank money only with an account', () => {
    const list = [...buys, e('sell', '2026-03-01', 50, 750, 'a'), e('nav', '2026-04-01', 0, 15)];
    expect(tradesOf(list, 'a').map(x => x.amount)).toEqual([-1000, 750]);
  });

  it('parses units', () => {
    expect([parseUnits('91.34'), parseUnits('1,000'), parseUnits('0'), parseUnits('a')]).toEqual([91.34, 1000, null, null]);
  });
});

describe('inOrder', () => {
  const funds = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  const keys = (order: string[]) => inOrder(funds, order).map(f => f.key);

  it('keeps data saved before there was an order', () => {
    expect(keys([])).toEqual(['a', 'b', 'c']);
  });

  it('follows the saved order, new funds last, gone funds ignored', () => {
    expect(keys(['c', 'gone', 'a'])).toEqual(['c', 'a', 'b']);
  });
});
