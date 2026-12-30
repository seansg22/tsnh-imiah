// A log of every change to saved data. Not shown in the UI yet.
// 'mom-' is the old sub app name: kept, users already have data under this key
export const HISTORY_KEY = 'mom-history';

type Item = { id: string };
export interface HistoryEntry {
  id: string;
  timestamp: string; // when the change was made
  area: string; // where: 'bank', 'bank.deposits', 'stock', ...
  action: 'add' | 'edit' | 'delete';
  itemId: string;
  parentId?: string; // the account of a deposit, saving or income
  before?: object; // delete: the whole item. edit: only the changed fields
  after?: object; // add: the whole item. edit: only the changed fields
}

// compares two lists by item id. A list inside an item is compared item by item, not copied whole.
export function changesOf(area: string, before: Item[], after: Item[], now: string, parentId?: string): HistoryEntry[] {
  const old = new Map(before.map(x => [x.id, x]));
  const kept = new Set(after.map(x => x.id));
  const entry = (action: HistoryEntry['action'], itemId: string, data: Pick<HistoryEntry, 'before' | 'after'>): HistoryEntry =>
    // an add has a fixed id, so two synced devices that both add the same auto deposit log it once
    ({ id: action === 'add' ? `add:${area}:${itemId}` : crypto.randomUUID(), timestamp: now, area, action, itemId, parentId, ...data });

  const out = before.filter(x => !kept.has(x.id)).map(x => entry('delete', x.id, { before: x }));
  for (const next of after) {
    const prev = old.get(next.id);
    if (!prev) {
      out.push(entry('add', next.id, { after: next }));
      continue;
    }
    const a = prev as unknown as Record<string, unknown>;
    const b = next as unknown as Record<string, unknown>;
    const was: Record<string, unknown> = {};
    const is: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (Array.isArray(a[k]) || Array.isArray(b[k])) {
        out.push(...changesOf(`${area}.${k}`, (a[k] ?? []) as Item[], (b[k] ?? []) as Item[], now, next.id));
      } else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
        was[k] = a[k];
        is[k] = b[k];
      }
    }
    if (Object.keys(is).length) out.push(entry('edit', next.id, { before: was, after: is }));
  }
  return out;
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

// ponytail: never trimmed, localStorage holds about 5MB; trim or move to the backend when it gets big
export function record(area: string, before: Item[], after: Item[]) {
  const changes = changesOf(area, before, after, new Date().toISOString());
  if (!changes.length) return;
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify([...loadHistory(), ...changes])); } catch { /* full or private mode: the data itself is already saved */ }
}
