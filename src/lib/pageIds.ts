import type { Page } from '../types';

// old page ids a saved 'baby-day:current-page' may still hold: the Mom and Dad sub apps, and the removed Expense and Coming up pages, the hidden Income page
const OLD_PAGES: Record<string, Page> = { mom: 'finance', momIncome: 'finance', financeIncome: 'finance', momEvents: 'finance', financeEvents: 'finance', new: 'gym', expense: 'bank' };

export const pageOf = (saved: string): Page => OLD_PAGES[saved] ?? (saved as Page);
