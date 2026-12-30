import type { Page } from '../types';

// the Finance pages are a sub app with its own bottom bar; 'finance', and 'financeIncome' are its Overall pages
export const isFinancePage = (p: Page) => ['finance', 'financeIncome', 'bank', 'stock', 'rsu', 'unitTrust'].includes(p);
