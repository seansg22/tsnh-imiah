import { type ReactNode, useLayoutEffect } from 'react';
import { BottomNav } from './BottomNav';
import { pageBg } from '../shared/cardStyle';
import { useApp } from '../../context/appStateContext';
import { isDadPage } from '../../lib/dadPage';

export function AppShell({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const dad = isDadPage(state.currentPage);
  // on <html>, not on the div below: popups are portaled to <body> and must get the theme too
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-theme', dad);
    if (dad) document.documentElement.dataset.theme = 'gym';
  }, [dad]);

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
