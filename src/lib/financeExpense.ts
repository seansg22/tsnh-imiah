import type { Region } from '../data/banks';

export const CATEGORIES = ['food', 'grocery', 'baby', 'transport', 'shopping', 'bills', 'health', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
// amount is in the account's currency; region keeps it readable after the account is deleted
export interface Expense { id: string; date: string; accountId: string; region: Region; category: Category; amount: number; note?: string }

// 'mom-' is the old sub app name: kept, users already have data under this key
export const EXPENSE_KEY = 'mom-expenses';

export function loadExpenses(): Expense[] {
  try {
    const raw = JSON.parse(localStorage.getItem(EXPENSE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
