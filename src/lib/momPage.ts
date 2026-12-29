import type { Page } from '../types';

// the Mom pages are a finance sub app with its own bottom bar; 'mom' is its Overall page
export const isMomPage = (p: Page) => ['mom', 'expense', 'bank', 'stock', 'rsu', 'momai'].includes(p);
