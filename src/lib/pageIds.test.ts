import { describe, expect, it } from 'vitest';
import { pageOf } from './pageIds';

describe('pageOf', () => {
  it('converts the old sub app page ids', () => {
    expect(['mom', 'momIncome', 'momEvents', 'financeEvents', 'new', 'expense'].map(pageOf)).toEqual(['finance', 'financeIncome', 'finance', 'finance', 'gym', 'bank']);
  });
  it('keeps current ids', () => {
    expect(['finance', 'gym', 'bank', 'today'].map(pageOf)).toEqual(['finance', 'gym', 'bank', 'today']);
  });
});
