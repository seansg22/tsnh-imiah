import type { Page } from '../types';

// the Dad pages are a sub app: own bottom bar and gym colors
export const isDadPage = (p: Page) => p === 'new' || p === 'calories' || p === 'workout';
