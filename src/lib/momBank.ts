import { addMonths, format, parseISO } from 'date-fns';
import { BANKS, type Bank, type Region } from '../data/banks';

export interface Deposit { id: string; date: string; amount: number; note?: string } // date: "YYYY-MM-DD"
// money moved to saving; rate is % a year. closed: ended early, the money and this interest went back to the account
export interface Saving extends Deposit { rate: number; months: number; closed?: { date: string; interest: number; amount?: number } } // amount: only when less than the saved money came back
export interface BankAccount { id: string; bankId: string; name: string; number?: string; deposits: Deposit[]; savings: Saving[] }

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
export const balance = (a: BankAccount) => {
  const returned = a.savings.map(s => ({ ...s, amount: returnedOf(s) }));
  return (Math.round(total(a.deposits) * 100) - Math.round(total(a.savings) * 100) + Math.round(total(returned) * 100)) / 100;
};

// the day a saving ends; a shorter month takes its last day (31 Jan + 1 month = 28 Feb)
export const maturityOf = (s: Saving) => format(addMonths(parseISO(s.date), s.months), 'yyyy-MM-dd');

// estimate: simple interest by month. Banks count days, so the real number differs a little.
export function interestOf(s: Saving, region: Region) {
  const scale = region === 'vn' ? 1 : 100; // VND has no cents
  return Math.round((s.amount * scale * s.rate * s.months) / 1200) / scale;
}

export const formatMoney = (n: number, region: Region) =>
  region === 'vn'
    ? `${n.toLocaleString('vi-VN')} ₫`
    : `S$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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
