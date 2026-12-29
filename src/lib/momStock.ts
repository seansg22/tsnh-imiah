import { differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { formatMoney, plain } from './momBank';

export type Market = 'hose' | 'nasdaq' | 'nyse'; // hose is in VND, the others in USD
// one buy. Only what the user typed is saved: the buy price and the shares come from the price API,
// so lots bought on mock prices correct themselves when the real API is plugged in.
export interface Lot { id: string; market: Market; symbol: string; amount: number; date: string; sold?: { date: string; price: number } } // price: per share
export interface Price { date: string; price: number } // one per day, oldest first

export const STOCK_KEY = 'mom-stocks';

export function loadLots(): Lot[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STOCK_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

// MOCK: swap the body for the real API call. Stable: a symbol has the same price on a day on every load.
export async function getPrices(market: Market, symbol: string, from: string, to: string): Promise<Price[]> {
  const seed = [...symbol].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7);
  const base = market === 'hose' ? 10_000 + seed * 90 : 10 + seed * 0.3;
  const round = (n: number) => (market === 'hose' ? Math.round(n / 100) * 100 : Math.round(n * 100) / 100);
  const end = parseISO(to);
  const days = differenceInCalendarDays(end, parseISO(from));
  return Array.from({ length: days + 1 }, (_, i) => {
    const date = subDays(end, days - i);
    const n = differenceInCalendarDays(date, new Date(2000, 0, 1));
    const wave = 0.18 * Math.sin(n / 47 + seed) + 0.07 * Math.sin(n / 11 + seed * 2) + 0.03 * Math.sin(n / 2.3 + seed);
    return { date: format(date, 'yyyy-MM-dd'), price: round(base * (1 + wave)) };
  });
}

// the price of that day, or of the last day before it (no trading on weekends)
export const priceOn = (prices: Price[], date: string) =>
  (prices.findLast(p => p.date <= date) ?? prices[0]).price;

// shares are fractional: the user buys by money. A sold lot is valued at its sell price.
export function resultOf(lot: Lot, prices: Price[]) {
  const buyPrice = priceOn(prices, lot.date);
  const shares = lot.amount / buyPrice;
  const price = lot.sold?.price ?? prices[prices.length - 1].price;
  const value = shares * price;
  const profit = value - lot.amount;
  return { buyPrice, shares, price, value, profit, percent: (profit / lot.amount) * 100 };
}

export type StockRow = [symbol: string, name: string];

// one list for all markets, best first: the exact symbol, a name starting with that word ("Sea Limited"),
// symbols starting with the text, a whole word of the name, the start of a word, then anywhere
export function searchStocks<T extends [symbol: string, name: string, ...rest: unknown[]]>(rows: T[], q: string, limit = 50): T[] {
  // without accents on both sides, so "giao duc" finds "Giáo Dục"
  const needle = plain(q.trim());
  const rank = (s: string, words: string) => {
    if (s === needle) return 0;
    if (words.startsWith(` ${needle} `)) return 1;
    if (s.startsWith(needle)) return 2;
    return words.includes(` ${needle} `) ? 3 : words.includes(` ${needle}`) ? 4 : 5;
  };
  // ranked once per row, not on every comparison: there are thousands of rows
  return rows
    .flatMap(row => {
      const s = plain(row[0]);
      const name = plain(row[1]);
      return `${s} ${name}`.includes(needle) ? [{ row, rank: rank(s, ` ${name} `) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(x => x.row);
}

export const stockMoney = (n: number, market: Market) =>
  market === 'hose'
    ? formatMoney(Math.round(n), 'vn')
    : `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
