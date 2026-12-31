import { useEffect } from 'react';
import { getAccount, hasLocalChanges, isAuto, isEnabled, sync } from '../lib/cloudSync';

const TICK_MS = 15_000;
const PULL_MS = 5 * 60_000;

// Every 15s, sync only if this device has unsent changes, so an idle app does not load the BE.
// Changes from other devices are pulled on first render, on regaining focus and every 5 min.
// Nothing runs while the app is not focused.
export function useCloudSync() {
  useEffect(() => {
    let last = 0;
    let busy = false;
    const run = (pullAfter: number) => {
      if (busy || document.visibilityState !== 'visible' || !document.hasFocus()) return;
      if (!getAccount() || !isEnabled() || !isAuto()) return;
      if (Date.now() - last < pullAfter && !hasLocalChanges()) return;
      busy = true;
      last = Date.now();
      sync().catch(() => {}).finally(() => { busy = false; }); // offline-safe: retry next tick
    };
    // focus and visibilitychange often fire together: the 15s gap makes that one call
    const onFocus = () => run(TICK_MS);

    run(0);
    const id = setInterval(() => run(PULL_MS), TICK_MS);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);
}
