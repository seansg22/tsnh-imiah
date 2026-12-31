import type { Region } from '../data/banks';

// one move of a unit trust. amount: buy = money paid, sell = money got, nav = price of one unit (units 0).
// accountId: only when the money moved in a bank account. region: the currency (vn: VND, sg: SGD)
export interface TrustEntry { id: string; kind: 'buy' | 'sell' | 'nav'; symbol: string; region: Region; date: string; units: number; amount: number; accountId?: string }
// 'mom-' is the old sub app name, kept like the other Finance keys
export const TRUST_KEY = 'mom-unit-trusts';

export function loadTrusts(): TrustEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TRUST_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

// the fund keys in the order the user dragged the cards into
export const TRUST_ORDER_KEY = 'mom-trust-order';

export function loadTrustOrder(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TRUST_ORDER_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

// funds not in the saved order (new ones, or nothing saved yet) keep their own order, after the others
export function inOrder<T extends { key: string }>(funds: T[], order: string[]): T[] {
  const rank = (f: T) => (order.includes(f.key) ? order.indexOf(f.key) : order.length);
  return [...funds].sort((a, b) => rank(a) - rank(b));
}

export const fundKey = (e: Pick<TrustEntry, 'symbol' | 'region'>) => `${e.region}|${e.symbol}`;

// units up to 4 decimals, "," groups thousands. null when not a clear positive number
export function parseUnits(text: string): number | null {
  const s = text.trim();
  const n = /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,4})?$/.test(s) ? Number(s.replace(/,/g, '')) : 0;
  return n > 0 ? n : null;
}

// one object per fund, computed from its entries. Cost is the average cost: a withdraw takes its share of it
export function fundsOf(entries: TrustEntry[]) {
  const groups = new Map<string, TrustEntry[]>();
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    const list = groups.get(fundKey(e));
    if (list) list.push(e);
    else groups.set(fundKey(e), [e]);
  }
  return [...groups].map(([key, list]) => {
    let units = 0, cost = 0, nav = 0, navDate = '', short = false;
    const sales: { date: string; profit: number }[] = [];
    for (const e of list) {
      // the last known price: typed, or what a buy or withdraw worked out to
      nav = e.kind === 'nav' ? e.amount : e.amount / e.units;
      navDate = e.date;
      if (e.kind === 'buy') {
        units += e.units;
        cost += e.amount;
      } else if (e.kind === 'sell') {
        if (e.units > units + 0.0001) short = true;
        const taken = units ? cost * Math.min(1, e.units / units) : 0;
        sales.push({ date: e.date, profit: e.amount - taken });
        units -= e.units;
        cost -= taken;
      }
    }
    if (units < 0.0001) units = cost = 0;
    const value = units * nav;
    const profit = value - cost;
    const { symbol, region, date: since } = list[0];
    // short: more was withdrawn than held on that day
    return { key, symbol, region, since, entries: list, units, cost, nav, navDate, value, profit, percent: cost ? (profit / cost) * 100 : 0, average: units ? cost / units : 0, sales, short };
  });
}
