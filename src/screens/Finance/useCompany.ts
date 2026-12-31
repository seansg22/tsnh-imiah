import { useEffect, useState } from 'react';
import type { Market, StockRow } from '../../lib/financeStock';

// company name of a stock code. The list is big, so it is loaded on its own
export function useCompany() {
  const [stocks, setStocks] = useState<Record<Market, StockRow[]>>();
  useEffect(() => {
    import('../../data/stocks.json').then(m => setStocks(m.default as unknown as Record<Market, StockRow[]>));
  }, []);
  // vn: a HOSE code, else a US one. Nothing for a company known only by its code
  return (symbol: string, vn: boolean) => {
    const name = (vn ? ['hose'] as const : ['nasdaq', 'nyse'] as const).flatMap(m => stocks?.[m] ?? []).find(([s]) => s === symbol)?.[1];
    return name === symbol ? undefined : name;
  };
}
