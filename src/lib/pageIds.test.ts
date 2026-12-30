import { describe, expect, it } from 'vitest';
import { pageOf } from './pageIds';

describe('pageOf', () => {
  it('converts the old sub app page ids', () => {
    expect(['mom', 'momIncome', 'momEvents', 'financeEvents', 'new', 'expense', 'financeIncome'].map(pageOf)).toEqual(['finance', 'finance', 'finance', 'finance', 'gym', 'bank', 'finance']);
  });
  it('keeps current ids', () => {
    expect(['finance', 'gym', 'bank', 'today'].map(pageOf)).toEqual(['finance', 'gym', 'bank', 'today']);
  });
});
