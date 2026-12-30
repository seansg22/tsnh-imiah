import type { Page } from '../types';

// the Finance pages are a sub app with its own bottom bar; 'finance', 'financeIncome' and 'financeEvents' are its Overall pages
export const isFinancePage = (p: Page) => ['finance', 'financeIncome', 'financeEvents', 'bank', 'stock', 'rsu', 'unitTrust'].includes(p);
