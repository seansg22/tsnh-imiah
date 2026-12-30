import type { Page } from '../types';

// the sub apps were Mom and Dad before: a saved 'baby-day:current-page' may still hold their old page ids
const OLD_PAGES: Record<string, Page> = { mom: 'finance', momIncome: 'financeIncome', momEvents: 'financeEvents', new: 'gym' };

export const pageOf = (saved: string): Page => OLD_PAGES[saved] ?? (saved as Page);
