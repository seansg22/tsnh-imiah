import type { Page } from '../types';

// the Gym pages are a sub app: own bottom bar and gym colors
export const isGymPage = (p: Page) => p === 'gym' || p === 'diet' || p === 'workout';
