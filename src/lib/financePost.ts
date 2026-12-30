// saving Bank data
import { record } from './history';
import { BANK_KEY, loadAccounts, type BankAccount } from './financeBank';

export function store(list: BankAccount[]) {
  const before = loadAccounts();
  try { localStorage.setItem(BANK_KEY, JSON.stringify(list)); record('bank', before, list); } catch { /* private mode: it just won't persist */ }
}
