import { describe, expect, it } from 'vitest';
import { pageOf } from './pageIds';

describe('pageOf', () => {
  it('converts the old sub app page ids', () => {
    expect(['mom', 'momIncome', 'momEvents', 'new'].map(pageOf)).toEqual(['finance', 'financeIncome', 'financeEvents', 'gym']);
  });
  it('keeps current ids', () => {
    expect(['finance', 'gym', 'bank', 'today'].map(pageOf)).toEqual(['finance', 'gym', 'bank', 'today']);
  });
});
