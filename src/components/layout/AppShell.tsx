import { type ReactNode } from 'react';
import { BottomNav } from './BottomNav';
import { pageBg } from '../shared/cardStyle';
import { useApp } from '../../context/appStateContext';
import { isDadPage } from '../../lib/dadPage';

export function AppShell({ children }: { children: ReactNode }) {
  const { state } = useApp();
  return (
    <div
      data-theme={isDadPage(state.currentPage) ? 'gym' : undefined}
      className={`relative w-full max-w-[430px] mx-auto min-h-screen ${pageBg} overflow-x-clip`}
    >
      <div style={{ paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}>
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
