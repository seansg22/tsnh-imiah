import { useEffect, useState } from 'react';

// screen state that must survive reopening the app: which full page is open and what was typed there.
// 'view:' keys stay on this device (see cloudSync).
const PREFIX = 'view:';
// the typed fields of the open form. Only one form is open at a time, so they share one namespace
export const FIELD = 'form.';

export function useSaved<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch { /* unreadable: start fresh */ }
    return initial instanceof Function ? initial() : initial;
  });
  useEffect(() => {
    try {
      if (value === undefined) localStorage.removeItem(PREFIX + key);
      else localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch { /* private mode: it just won't persist */ }
  }, [key, value]);
  return [value, setValue] as const;
}

// which form is open. Opening or closing one forgets the fields typed before
export function useSavedForm<T>(key: string) {
  const [form, setForm] = useSaved<T | null>(key, null);
  function open(next: T | null) {
    try {
      Object.keys(localStorage).filter(k => k.startsWith(PREFIX + FIELD)).forEach(k => localStorage.removeItem(k));
    } catch { /* private mode: nothing was saved */ }
    setForm(next);
  }
  return [form, open] as const;
}
