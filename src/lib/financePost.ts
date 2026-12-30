// saving Bank data, shared by the Bank and Overall pages
import { BANKS } from '../data/banks';
import { dateValue } from './gymFood';
import { record } from './history';
import { BANK_KEY, loadAccounts, postDue, type BankAccount } from './financeBank';
import { loadHoldings, tradesOf } from './financeStock';

export function store(list: BankAccount[]) {
  const before = loadAccounts();
  try { localStorage.setItem(BANK_KEY, JSON.stringify(list)); record('bank', before, list); } catch { /* private mode: it just won't persist */ }
}

// load, add what came due, and save it
export function loadAndPost() {
  const today = dateValue(new Date().toISOString());
  const saved = loadAccounts();
  const lots = loadHoldings();
  const next = saved.map(a => postDue(a, today, BANKS.find(b => b.id === a.bankId)?.region ?? 'sg', tradesOf(lots, a.id)));
  if (next.some((a, i) => a !== saved[i])) store(next);
  return next;
}
