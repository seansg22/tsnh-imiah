import { describe, expect, it } from 'vitest';
import { changesOf } from './history';

const now = '2026-12-29T10:00:00.000Z';
const account = { id: 'a', name: 'Main', deposits: [{ id: 'd1', amount: 100 }], savings: [] as { id: string }[] };

describe('changesOf', () => {
  it('logs nothing when nothing changed', () => {
    expect(changesOf('bank', [account], [structuredClone(account)], now)).toEqual([]);
    expect(changesOf('bank', [], [], now)).toEqual([]);
  });

  it('logs an added and a deleted item whole', () => {
    expect(changesOf('bank', [], [account], now)).toMatchObject([{ id: 'add:bank:a', action: 'add', after: account }]);
    expect(changesOf('bank', [account], [], now)).toMatchObject([{ action: 'delete', itemId: 'a', before: account }]);
  });

  it('logs only the changed fields of an edit', () => {
    expect(changesOf('bank', [account], [Object.assign({}, account, { name: 'Daily' })], now))
      .toMatchObject([{ action: 'edit', before: { name: 'Main' }, after: { name: 'Daily' } }]);
  });

  it('logs a change inside a list as its own entry', () => {
    const next = { ...account, deposits: [...account.deposits, { id: 'd2', amount: 50 }] };
    const log = changesOf('bank', [account], [next], now);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ area: 'bank.deposits', action: 'add', itemId: 'd2', parentId: 'a' });
  });
});
