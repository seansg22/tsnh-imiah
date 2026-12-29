import { describe, expect, it } from 'vitest';
import { getPrices, priceOn, resultOf, searchStocks, sellLot, type Lot, type StockRow } from './momStock';

const lot: Lot = { id: '1', market: 'nasdaq', symbol: 'AAPL', amount: 1000, date: '2026-01-02' };
const prices = [{ date: '2026-01-02', price: 100 }, { date: '2026-01-05', price: 120 }];

describe('momStock', () => {
  it('values an open lot at the latest price', () => {
    expect(resultOf(lot, prices)).toMatchObject({ shares: 10, value: 1200, profit: 200, percent: 20 });
  });

  it('values a sold lot at the sell price', () => {
    expect(resultOf({ ...lot, sold: { date: '2026-01-05', price: 90 } }, prices)).toMatchObject({ value: 900, profit: -100 });
  });

  it('takes the last price before a day with no trading', () => {
    expect(priceOn(prices, '2026-01-04')).toBe(100);
  });

  it('searches by symbol first, then name, and caps the result', () => {
    const rows: StockRow[] = [['AFPT', 'x'], ['ABC', 'fpt holding'], ['FPTS', 'x'], ['FPT', 'x']];
    expect(searchStocks(rows, ' fpt ').map(r => r[0])).toEqual(['FPT', 'ABC', 'FPTS', 'AFPT']);
    expect(searchStocks(rows, 'fpt', 2)).toHaveLength(2);
  });

  it('keeps a whole word of the name ahead of matches inside a word', () => {
    const rows: StockRow[] = [['AAA', 'Research Co'], ['BBB', 'Seaboard'], ['SE', 'Sea Limited']];
    expect(searchStocks(rows, 'sea').map(r => r[0])).toEqual(['SE', 'BBB', 'AAA']);
  });

  it('puts the exact symbol above everything', () => {
    const rows: StockRow[] = [['SEAT', 'x'], ['SE', 'Sea Limited'], ['SEA', 'x']];
    expect(searchStocks(rows, 'sea').map(r => r[0])).toEqual(['SEA', 'SE', 'SEAT']);
  });

  it('finds Vietnamese names typed without accents', () => {
    const rows: StockRow[] = [['EBS', 'Sách Giáo Dục HN'], ['DAD', 'ĐTPT Giáo dục ĐN'], ['FPT', 'x']];
    expect(searchStocks(rows, 'giao duc').map(r => r[0])).toEqual(['EBS', 'DAD']);
    expect(searchStocks(rows, 'giáo dục')).toHaveLength(2);
    expect(searchStocks(rows, 'dtpt').map(r => r[0])).toEqual(['DAD']);
  });

  it('uses the typed buy price, and the day price for a lot saved without one', () => {
    expect(resultOf({ ...lot, price: 80 }, prices)).toMatchObject({ buyPrice: 80, shares: 12.5, value: 1500 });
    expect(resultOf(lot, prices).buyPrice).toBe(100);
    expect(resultOf({} as Lot, prices).buyPrice).toBe(100);
  });

  it('splits a lot on a part sale and keeps the money paid', () => {
    const sold = { date: '2026-01-05', price: 120 };
    expect(sellLot(lot, 1, sold, '2')).toEqual([{ ...lot, sold }]);
    expect(sellLot(lot, 0.3, sold, '2')).toEqual([{ ...lot, amount: 700 }, { ...lot, id: '2', amount: 300, sold }]);
  });

  it('mocks one price per day, the same whatever the range', async () => {
    const long = await getPrices('hose', 'FPT', '2026-01-01', '2026-01-10');
    const short = await getPrices('hose', 'FPT', '2026-01-09', '2026-01-10');
    expect(long).toHaveLength(10);
    expect(long.slice(-2)).toEqual(short);
  });
});
