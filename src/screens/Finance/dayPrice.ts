import { useEffect, useState } from 'react';
import { getPrices, priceOn, type Market } from '../../lib/financeStock';
import { format, parseISO, subDays } from 'date-fns';

// the price of a day, to pre-fill a price box. undefined while loading, never another stock's or day's
export function useDayPrice(market: Market | undefined, symbol: string | undefined, date: string) {
  const [got, setGot] = useState<{ key: string; price: number }>();
  const key = `${market}:${symbol}:${date}`;
  useEffect(() => {
    if (!market || !symbol) return;
    // a few days back: there is no price on a weekend
    getPrices(market, symbol, format(subDays(parseISO(date), 10), 'yyyy-MM-dd'), date)
      .then(prices => setGot({ key, price: priceOn(prices, date) }))
      .catch(() => {}); // the box stays empty, the user types the price
  }, [market, symbol, date, key]);
  return got?.key === key ? got.price : undefined;
}

export const priceString = (price: number | undefined, market?: Market) =>
  price === undefined ? '' : market === 'hose' ? String(price) : price.toFixed(2);
