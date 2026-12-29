import type { Page } from '../types';

// the Mom pages are a finance sub app with its own bottom bar; 'mom', 'momIncome' and 'momEvents' are its Overall pages
export const isMomPage = (p: Page) => ['mom', 'momIncome', 'momEvents', 'expense', 'bank', 'stock', 'rsu'].includes(p);
