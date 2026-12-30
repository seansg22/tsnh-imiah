import { addDays, addMonths, differenceInCalendarDays, format, getDaysInMonth, parseISO, subDays } from 'date-fns';
import { BANKS, type Bank, type Region } from '../data/banks';

export interface Deposit { id: string; date: string; amount: number; note?: string; kind?: 'income' | 'interest' | 'transfer' } // date: "YYYY-MM-DD"; kind: not typed as a deposit. A transfer out has a negative amount
// day: 1-31 of the month, or the weekday (0 = Sunday) when weekly. from: only dates after it are added
export interface Schedule { id: string; every: 'day' | 'week' | 'month'; day: number; from: string }
export interface Income extends Schedule { amount: number; name?: string } // always monthly
export interface Interest extends Schedule { rate: number } // % a year, on the balance
// money moved to saving; rate is % a year. closed: ended early, the money and this interest went back to the account
// noDeduct: the money did not come from the account balance (old savings have no field: they did)
export interface Saving extends Deposit { rate: number; months: number; noDeduct?: boolean; closed?: { date: string; interest: number; amount?: number; noCredit?: boolean } } // amount: only when less than the saved money came back. noCredit: the money did not go back into the account
export interface BankAccount { id: string; bankId: string; name: string; number?: string; deposits: Deposit[]; savings: Saving[]; incomes?: Income[]; interest?: Interest }

export const PERIODS = [1, 3, 6, 9, 12, 13, 18, 24, 36]; // months
export const MAX_PARTS = 50;

// yearly rate in percent; Vietnamese type "5,5"
export function parseRate(text: string): number | null {
  const s = text.trim();
  const n = /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : 0;
  return n > 0 && n <= 100 ? n : null;
}

// equal parts that add up to the amount exactly: the leftover goes one unit each to the first parts.
// null when the count is not a whole number from 1 to MAX_PARTS, or a part would be empty.
export function splitAmount(amount: number, parts: number, region: Region): number[] | null {
  const scale = region === 'vn' ? 1 : 100; // VND has no cents
  const units = Math.round(amount * scale);
  if (!Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS || parts > units) return null;
  const base = Math.floor(units / parts);
  return Array.from({ length: parts }, (_, i) => (base + (i < units % parts ? 1 : 0)) / scale);
}

// 'mom-' is the old sub app name: kept, users already have data under this key
export const BANK_KEY = 'mom-bank-accounts';

export function loadAccounts(): BankAccount[] {
  try {
    const raw = JSON.parse(localStorage.getItem(BANK_KEY) ?? '[]');
    // accounts saved before savings existed have no list, and a sync merge drops an empty one
    return Array.isArray(raw) ? raw.map(a => ({ ...a, deposits: a.deposits ?? [], savings: a.savings ?? [] })) : [];
  } catch {
    return [];
  }
}

// summed in cents, so 0.1 + 0.2 stays 0.3
export const total = (list: Deposit[]) => list.reduce((sum, d) => sum + Math.round(d.amount * 100), 0) / 100;

export const openSavings = (a: BankAccount) => a.savings.filter(s => !s.closed);

// the money a closed saving brought back: the saved amount (or less, if the bank kept some) plus the interest
export const returnedOf = (s: Saving) =>
  s.closed ? (Math.round((s.closed.amount ?? s.amount) * 100) + Math.round(s.closed.interest * 100)) / 100 : 0;

// what is left in the account: moving to saving takes money out of it, closing brings money back
// trades: money moved by stocks (tradesOf), negative for a buy
export const balance = (a: BankAccount, trades: { amount: number }[] = []) => {
  const returned = a.savings.filter(s => !s.closed?.noCredit).map(s => ({ ...s, amount: returnedOf(s) }));
  const traded = trades.reduce((sum, x) => sum + Math.round(x.amount * 100), 0);
  return (Math.round(total(a.deposits) * 100) - Math.round(total(a.savings.filter(s => !s.noDeduct)) * 100) + Math.round(total(returned) * 100) + traded) / 100;
};

// what arrives on the other side. rate: VND for 1 SGD, only used between regions
export function convert(amount: number, from: Region, to: Region, rate: number) {
  if (from === to) return amount;
  return from === 'sg' ? Math.round(amount * rate) : Math.round((amount * 100) / rate) / 100;
}

// money out of one account and into another: a negative entry and a positive one
export function transfer(list: BankAccount[], fromId: string, toId: string, sent: number, received: number, date: string, note?: string): BankAccount[] {
  const add = (a: BankAccount, amount: number): BankAccount => ({ ...a, deposits: [...a.deposits, { id: crypto.randomUUID(), date, amount, note, kind: 'transfer' }] });
  return list.map(a => (a.id === fromId ? add(a, -sent) : a.id === toId ? add(a, received) : a));
}

// a day that the month does not have (31 in April) falls on its last day
const isDue = (r: Schedule, d: Date) =>
  r.every === 'day' || (r.every === 'week' ? d.getDay() === r.day : d.getDate() === Math.min(r.day, getDaysInMonth(d)));

// the first date after today (and after the rule's start) that the rule pays
export function nextDue(r: Schedule, today: string): string {
  let d = addDays(parseISO(r.from > today ? r.from : today), 1);
  while (!isDue(r, d)) d = addDays(d, 1);
  return format(d, 'yyyy-MM-dd');
}

// adds every income and interest that came due up to today, also the ones missed while the app was closed.
// The ids come from the rule and the date, so running it twice (or on two synced devices) adds nothing twice.
// Returns the same object when there is nothing to add.
export function postDue(a: BankAccount, today: string, region: Region, trades: { date: string; amount: number }[] = []): BankAccount {
  const incomes = a.incomes ?? [];
  const rules: (Income | Interest)[] = a.interest ? [...incomes, a.interest] : incomes;
  if (!rules.length) return a;
  const scale = region === 'vn' ? 1 : 100;
  const have = new Set(a.deposits.map(d => d.id));
  let out = a;
  const first = rules.map(r => r.from).sort()[0];
  for (let d = addDays(parseISO(first), 1), date = format(d, 'yyyy-MM-dd'); date <= today; d = addDays(d, 1), date = format(d, 'yyyy-MM-dd')) {
    for (const r of rules) {
      const id = `auto-${r.id}-${date}`;
      if (date <= r.from || have.has(id) || !isDue(r, d)) continue;
      let amount: number;
      if ('rate' in r) {
        // the days since the last interest date (or since the rule was set)
        let prev = subDays(d, 1);
        while (format(prev, 'yyyy-MM-dd') > r.from && !isDue(r, prev)) prev = subDays(prev, 1);
        // ponytail: simple interest on the balance at the end of the period, banks use each day's balance
        const before = balance({
          ...out,
          deposits: out.deposits.filter(x => x.date < date),
          savings: out.savings.filter(s => s.date < date).map(s => (s.closed && s.closed.date >= date ? { ...s, closed: undefined } : s)),
        }, trades.filter(x => x.date < date));
        amount = Math.round((before * scale * r.rate * differenceInCalendarDays(d, prev)) / 36500) / scale;
      } else amount = r.amount;
      if (amount > 0) {
        const note = 'rate' in r ? undefined : r.name;
        out = { ...out, deposits: [...out.deposits, { id, date, amount, note, kind: 'rate' in r ? 'interest' : 'income' }] };
      }
    }
  }
  return out;
}

// an unchanged rule keeps its start; a new or changed one starts today, so no old date is added again
export function keepFrom<T extends Schedule>(next: T, old?: T): T {
  const same = old && (Object.keys({ ...old, ...next }) as (keyof T)[]).every(k => k === 'from' || old[k] === next[k]);
  return same ? old : next;
}

// the day a saving ends; a shorter month takes its last day (31 Jan + 1 month = 28 Feb)
export const maturityOf = (s: Saving) => format(addMonths(parseISO(s.date), s.months), 'yyyy-MM-dd');

// estimate: simple interest by month. Banks count days, so the real number differs a little.
export function interestOf(s: Saving, region: Region) {
  const scale = region === 'vn' ? 1 : 100; // VND has no cents
  return Math.round((s.amount * scale * s.rate * s.months) / 1200) / scale;
}

// interest for the days really held, at a yearly rate (an early close)
export function interestForDays(amount: number, rate: number, from: string, to: string, region: Region) {
  const scale = region === 'vn' ? 1 : 100;
  return Math.round((amount * scale * rate * Math.max(0, differenceInCalendarDays(parseISO(to), parseISO(from)))) / 36500) / scale;
}

export const formatMoney = (n: number, region: Region) =>
  region === 'vn'
    ? `${n.toLocaleString('vi-VN')} ₫`
    : `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SGD`;

// null when the text is not a clear positive amount: a wrong guess would save wrong money.
// VND has no cents, "." or "," only group thousands. SGD: "," groups thousands, "." is the decimal point.
export function parseAmount(text: string, region: Region): number | null {
  const s = text.trim();
  const ok = region === 'vn' ? /^(\d+|\d{1,3}([.,]\d{3})+)$/ : /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/;
  if (!ok.test(s)) return null;
  const n = Number(s.replace(region === 'vn' ? /[.,]/g : /,/g, ''));
  return n > 0 ? n : null;
}

// like parseAmount, but nothing or 0 is a valid answer: an early close often pays no interest
export const parseInterest = (text: string, region: Region) => (/^0*$/.test(text.trim()) ? 0 : parseAmount(text, region));

// lower case without Vietnamese accents, so "a chau" finds "Á Châu"
export const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export function searchBanks(q: string): Bank[] {
  const needle = plain(q.trim());
  return BANKS.filter(b => plain(`${b.name} ${b.full ?? ''}`).includes(needle));
}
