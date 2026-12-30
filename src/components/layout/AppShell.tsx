import { type ReactNode, useLayoutEffect } from 'react';
import { BottomNav } from './BottomNav';
import { pageBg } from '../shared/cardStyle';
import { useApp } from '../../context/appStateContext';
import { isGymPage } from '../../lib/gymPage';
import { isFinancePage } from '../../lib/financePage';

export function AppShell({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const theme = isGymPage(state.currentPage) ? 'gym' : isFinancePage(state.currentPage) ? 'finance' : null;
  // on <html>, not on the div below: popups are portaled to <body> and must get the theme too
  useLayoutEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else document.documentElement.removeAttribute('data-theme');
    // the phone paints its own top bar with theme-color; IMIAH keeps the peach from index.html
    const top = getComputedStyle(document.documentElement).getPropertyValue('--c-pageTop').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme ? `rgb(${top.split(' ').join(',')})` : '#FFAB76');
  }, [theme]);

  return (
    <div
      className={`relative w-full max-w-[430px] mx-auto min-h-screen ${pageBg} overflow-x-clip`}
    >
      <div style={{ paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}>
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
