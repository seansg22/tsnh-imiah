import { describe, expect, it } from 'vitest';
import { balance, type BankAccount } from './financeBank';
import { tradesOf } from './financeStock';

const account: BankAccount = { id: 'a', bankId: 'x', name: '', deposits: [{ id: 'd', date: '2026-01-01', amount: 100 }], savings: [] };

describe('expenses', () => {
  it('come out of their own account only', () => {
    const list = [
      { id: '1', date: '2026-01-02', accountId: 'a', region: 'sg' as const, category: 'food' as const, amount: 30.1 },
      { id: '2', date: '2026-01-02', accountId: 'b', region: 'sg' as const, category: 'food' as const, amount: 5 },
    ];
    expect(balance(account, tradesOf(list, 'a'))).toBe(69.9);
  });
});
