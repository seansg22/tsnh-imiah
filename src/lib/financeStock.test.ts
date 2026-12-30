import { describe, expect, it, vi, afterEach } from 'vitest';
import { getPrices, historyOf, priceOn, resultOf, searchStocks, sellLot, tradesOf, type Lot, type StockRow, sellRsus, vestPriceOf, vestRsu, type Rsu } from './financeStock';

const lot: Lot = { id: '1', market: 'nasdaq', symbol: 'AAPL', amount: 1000, date: '2026-01-02' };
const prices = [{ date: '2026-01-02', price: 100 }, { date: '2026-01-05', price: 120 }];

describe('financeStock', () => {
  it('values an open lot at the latest price', () => {
    expect(resultOf(lot, prices)).toMatchObject({ shares: 10, value: 1200, profit: 200, percent: 20 });
  });

  it('counts only the shares still held', () => {
    const h = historyOf(sellLot(lot, 0.4, { date: '2026-01-05', price: 120 }, '2'), prices);
    expect(h.buys).toMatchObject([{ ids: ['1'], shares: 6, amount: 600, open: { id: '1' } }]);
    expect(h.marks).toHaveLength(3); // both pieces' buy and the sale
    expect(h).toMatchObject({ held: 6, cost: 600, profit: 120, percent: 20 });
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

  it('moves bank money only for lots saved with an account', () => {
    const banked: Lot = { ...lot, accountId: 'a', paid: 1350, sold: { date: '2026-01-05', price: 120, accountId: 'b', received: 1600 } };
    const old: Lot = { ...lot, id: '2', sold: { date: '2026-01-05', price: 120 } };
    expect(tradesOf([old, {} as Lot], 'a')).toEqual([]);
    expect(tradesOf([old, banked], 'a').map(x => x.amount)).toEqual([-1350]);
    expect(tradesOf([old, banked], 'b').map(x => x.amount)).toEqual([1600]);
  });

  it('splits the money paid on a part sale, in whole VND for HOSE', () => {
    const hose: Lot = { ...lot, market: 'hose', amount: 1000, accountId: 'a', paid: 1000 };
    const [kept, out] = sellLot(hose, 1 / 3, { date: '2026-01-05', price: 1 }, '2');
    expect([kept.paid, out.paid]).toEqual([667, 333]);
  });

  it('mocks one price per day, the same whatever the range', async () => {
    vi.stubEnv('VITE_ITICK_API_KEY', '');
    const long = await getPrices('hose', 'FPT', '2026-01-01', '2026-01-10');
    const short = await getPrices('hose', 'FPT', '2026-01-09', '2026-01-10');
    expect(long).toHaveLength(10);
    expect(long.slice(-2)).toEqual(short);
  });
});

it('sellRsus: takes the oldest vested grants first and splits the money', () => {
  const grant = (id: string, date: string) => ({ id, date, market: 'nyse' as const, symbol: 'SE', shares: 10 });
  const list = [grant('b', '2026-02-01'), grant('a', '2026-01-01'), grant('later', '2027-01-01')];
  let n = 0;
  const out = sellRsus(list, 'nyse', 'SE', 15, { date: '2026-03-01', price: 100, accountId: 'x', received: 2000 }, () => `new${n++}`);
  expect(out.map(r => [r.id, r.shares, r.sold?.received])).toEqual([
    ['b', 5, undefined], ['new1', 5, 666.67], ['a', 10, 1333.33], ['later', 10, undefined],
  ]);
});

it('vestPriceOf: old entries use the price of the vest day, a typed price wins', () => {
  const old = { id: '1', market: 'nyse' as const, symbol: 'SE', shares: 10, date: '2026-01-05' };
  expect(vestPriceOf(old, prices)).toBe(120);
  expect(vestPriceOf({ ...old, price: 90 }, prices)).toBe(90);
  expect(vestPriceOf({ ...old, price: undefined }, prices)).toBe(120);
});

describe('vestRsu', () => {
  const se = { market: 'nyse' as const, symbol: 'SE' };
  const grant = { id: 'g', date: '2026-03-01', shares: 16 };
  const whole: Rsu = { ...se, id: 'g-0', grant, date: grant.date, shares: 16 };
  const vested: Rsu = { ...se, id: 'v', grant, date: '2026-10-01', shares: 4, price: 90 };
  const old: Rsu = { ...se, id: 'o', date: '2026-01-01', shares: 5, price: 80 };

  it('vests the typed number', () => {
    const out = vestRsu([old, whole], 4, '2026-10-01', 90, () => 'v');
    expect(out).toEqual([old, { ...whole, shares: 12 }, vested]);
  });

  it('takes the batches of an old scheduled grant oldest first', () => {
    const scheduled = { ...grant, years: 1, every: 6 };
    const batch = (i: number, date: string): Rsu => ({ ...se, id: `g-${i}`, grant: scheduled, date, shares: 8 });
    const out = vestRsu([batch(1, '2027-03-01'), batch(0, '2026-09-01')], 10, '2026-10-01', 90, () => 'v');
    expect(out).toEqual([{ ...batch(1, '2027-03-01'), shares: 6 }, { ...vested, grant: scheduled, shares: 10 }]);
  });

  it('takes from the oldest grant first, and only grants given by that day', () => {
    const later = { id: 'h', date: '2026-06-01', shares: 8 };
    const second: Rsu = { ...se, id: 'h-0', grant: later, date: later.date, shares: 8 };
    let n = 0;
    expect(vestRsu([second, whole], 20, '2026-10-01', 90, () => `v${n++}`)).toEqual([
      { ...second, shares: 4 }, { ...vested, id: 'v0', shares: 16 }, { ...vested, id: 'v1', grant: later, shares: 4 },
    ]);
    expect(vestRsu([second], 1, '2026-05-01', 90, () => 'v')).toEqual([second]);
  });

  it('does nothing without unvested shares', () => {
    expect(vestRsu([], 1, '2026-10-01', 90, () => 'v')).toEqual([]);
  });
});

describe('getPrices with a key', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('asks once in 24 hours, fills the days without trading and keeps the old prices when a refresh fails', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-30T12:00:00Z') });
    vi.stubEnv('VITE_ITICK_API_KEY', 'k');
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    // midnight in Vietnam, Dec 25 and Dec 29
    const data = [{ t: Date.parse('2026-12-24T17:00:00Z'), c: 100 }, { t: Date.parse('2026-12-28T17:00:00Z'), c: 120 }];
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data }) });
    vi.stubGlobal('fetch', fetch);

    expect(await getPrices('hose', 'HPG', '2026-12-24', '2026-12-30')).toEqual(
      [100, 100, 100, 100, 100, 120, 120].map((price, i) => ({ date: `2026-12-${24 + i}`, price })));
    await getPrices('hose', 'HPG', '2026-12-29', '2026-12-30');
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'));
    fetch.mockResolvedValue({ ok: false, status: 500 });
    expect(await getPrices('hose', 'HPG', '2026-12-31', '2026-12-31')).toEqual([{ date: '2026-12-31', price: 120 }]);
    expect(fetch).toHaveBeenCalledTimes(2);
    await expect(getPrices('hose', 'VNM', '2026-12-31', '2026-12-31')).rejects.toThrow('no price');
  });

  it('queues the 6th stock and asks again after a 429', async () => {
    vi.useFakeTimers({ now: new Date('2027-01-05T12:00:00Z') });
    vi.stubEnv('VITE_ITICK_API_KEY', 'k');
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    const ok = { ok: true, status: 200, json: async () => ({ data: [{ t: Date.parse('2027-01-04T17:00:00Z'), c: 1 }] }) };
    const fetch = vi.fn().mockResolvedValue(ok);
    vi.stubGlobal('fetch', fetch);
    vi.resetModules(); // a fresh line: the test above used some slots
    const fresh = await import('./financeStock');

    const all = Promise.all(['A', 'B', 'C', 'D', 'E', 'F'].map(s => fresh.getPrices('hose', s, '2027-01-05', '2027-01-05')));
    await vi.advanceTimersByTimeAsync(69_000);
    expect(fetch).toHaveBeenCalledTimes(5);
    fetch.mockResolvedValueOnce({ ok: false, status: 429 });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetch).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(71_000);
    expect(fetch).toHaveBeenCalledTimes(7);
    expect(await all).toHaveLength(6);
  });

  it('does not ask again when the storage is full, the stock has no data or another tab is asking', async () => {
    vi.stubEnv('VITE_ITICK_API_KEY', 'k');
    const store = new Map<string, string>();
    const setItem = vi.fn((k: string, v: string) => { store.set(k, v); });
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem });
    const answer = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ code: 0, data }) });
    const fetch = vi.fn().mockResolvedValue(answer([{ t: Date.parse('2027-01-04T17:00:00Z'), c: 1 }]));
    vi.stubGlobal('fetch', fetch);
    // the browser's lock: one at a time per name
    let held = Promise.resolve<unknown>(undefined);
    vi.stubGlobal('navigator', { locks: { request: (_: string, run: () => Promise<unknown>) => (held = held.then(run, run)) } });
    const open = async () => { vi.resetModules(); return import('./financeStock'); };
    const ask = (tab: { getPrices: typeof getPrices }, symbol: string) => tab.getPrices('hose', symbol, '2027-01-05', '2027-01-05');

    const [one, two] = [await open(), await open()];
    await Promise.all([ask(one, 'TAB'), ask(two, 'TAB')]);
    expect(fetch).toHaveBeenCalledTimes(1);

    setItem.mockImplementationOnce(() => { throw new Error('full'); });
    await ask(one, 'FULL');
    await ask(one, 'FULL');
    expect(fetch).toHaveBeenCalledTimes(2);

    fetch.mockResolvedValue(answer(null));
    await expect(ask(one, 'NONE')).rejects.toThrow('no price');
    await expect(ask(await open(), 'NONE')).rejects.toThrow('no price'); // after a reload
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
