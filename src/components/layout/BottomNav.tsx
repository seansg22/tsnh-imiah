import { Home, Star, Sparkles, TrendingUp, Settings, Baby, CalendarDays, CalendarClock, Coins, Compass, UserRound, Utensils, Milk, Apple, Dumbbell, ChartPie, LayoutGrid, Receipt, Wallet, Landmark, Gift, PiggyBank } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/appStateContext';
import { useLang } from '../../i18n/langContext';
import type { UiKey } from '../../i18n/ui';
import { milestones } from '../../data/weeklyDevelopment';
import { isOverdue } from '../../lib/milestones';
import { useBabyAge } from '../../hooks/useBabyAge';
import { isGymPage } from '../../lib/gymPage';
import { isFinancePage } from '../../lib/financePage';
import type { Page } from '../../types';

const homeOptions: { page: Page; icon: React.ElementType; label: UiKey }[] = [
  { page: 'today',    icon: Home,         label: 'nav.today'    },
  { page: 'insights', icon: Sparkles,     label: 'nav.insights' },
  { page: 'food',     icon: Utensils,     label: 'nav.food'     },
  { page: 'finance',      icon: PiggyBank,        label: 'nav.finance'      },
  { page: 'gym',      icon: Dumbbell,        label: 'nav.gym'      },
];

const progressOptions: { page: Page; icon: React.ElementType; label: UiKey }[] = [
  { page: 'babyprofile', icon: UserRound,  label: 'nav.babyProfile' },
  { page: 'milestones',  icon: Star,       label: 'nav.milestones'   },
  { page: 'growth',      icon: TrendingUp, label: 'nav.growth'       },
  { page: 'fooddiary',  icon: Milk,       label: 'nav.diary'        }, // also covers 'sleep'
  { page: 'wonderweek',  icon: CalendarDays, label: 'nav.wonderWeek' },
];

// the Apps tab of the Gym and Finance bars: a menu to switch app
const appOptions: { page: Page; icon: React.ElementType; label: UiKey }[] = [
  { page: 'today', icon: Baby,      label: 'nav.imiah' },
  { page: 'finance',   icon: PiggyBank, label: 'nav.finance'   },
  { page: 'gym',   icon: Dumbbell,   label: 'nav.gym'   },
];

// the Gym pages turn the bar into its own app
const gymTabs: { page: Page; icon: React.ElementType; label: UiKey }[] = [
  { page: 'gym',      icon: ChartPie, label: 'nav.overall'  },
  { page: 'diet', icon: Apple,           label: 'nav.gymDiet' },
  { page: 'workout',  icon: Dumbbell,        label: 'nav.gymWorkout'  },
];

// Finance bar: the app menu, the Overall dropdown, Expense, the Wallet dropdown
const overallOptions: typeof gymTabs = [
  { page: 'finance',       icon: ChartPie,      label: 'nav.financeAssets' },
  { page: 'financeIncome', icon: Coins,         label: 'nav.financeIncome' },
  { page: 'financeEvents', icon: CalendarClock, label: 'nav.financeEvents' },
];
const financeTabs: typeof gymTabs = [
  { page: 'expense', icon: Receipt, label: 'nav.financeExpense' },
];
const walletOptions: typeof gymTabs = [
  { page: 'bank', icon: Landmark,  label: 'nav.financeBank' },
  { page: 'stock',   icon: TrendingUp, label: 'nav.financeStock'   },
  { page: 'rsu',     icon: Gift,       label: 'nav.financeRsu'     },
];

const tab = (active: boolean) =>
  `w-full h-full flex flex-col items-center justify-center gap-0.5 px-3 rounded-full text-[11px] leading-tight font-semibold transition-colors ${
    active ? 'text-peachDark bg-peachLight/60' : 'text-textMuted'
  }`;

export function BottomNav() {
  const { state, dispatch } = useApp();
  const { t } = useLang();
  const [showProgress, setShowProgress] = useState(false);
  const [openMenu, setOpenMenu] = useState(''); // the label of the open dropdown
  const menuRef = useRef<HTMLDivElement>(null);

  const isProgressActive = state.currentPage === 'milestones' || state.currentPage === 'growth' || state.currentPage === 'fooddiary' || state.currentPage === 'sleep' || state.currentPage === 'babyprofile' || state.currentPage === 'wonderweek';
  const isGym = isGymPage(state.currentPage);
  const isFinance = isFinancePage(state.currentPage);
  const isHomeActive = state.currentPage === 'today' || state.currentPage === 'insights' || state.currentPage === 'food' || state.currentPage === 'gym';
  const { currentWeek } = useBabyAge(state.babyProfile?.birthDate ?? null);
  const achieved = new Set(state.achievedMilestones);
  const skipped = new Set(state.skippedMilestones);
  const unfinishedMilestones = milestones.filter(m => isOverdue(m, currentWeek, achieved, skipped)).length;

  useEffect(() => {
    if (!showProgress) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowProgress(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showProgress]);

  useEffect(() => {
    if (!openMenu) return;
    function handleClickOutside(e: MouseEvent) {
      if (!(e.target as Element).closest(`[data-menu="${openMenu}"]`)) setOpenMenu('');
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenu]);

  function navigate(page: Page) {
    setShowProgress(false);
    setOpenMenu('');
    dispatch({ type: 'SET_PAGE', payload: page });
  }

  const tabButton = ({ page, icon: Icon, label }: (typeof gymTabs)[number], cls = tab) => {
    const active = state.currentPage === page;
    return (
      <button key={page} onClick={() => navigate(page)} className={cls(active)}>
        <Icon size={20} strokeWidth={active ? 2.5 : 1.8} />
        <span>{t(label)}</span>
      </button>
    );
  };
  // Finance tabs: the active one is a solid pill
  const financeTab = (active: boolean) => (active ? `${tab(false)} !text-pageBottom bg-peachDark` : tab(false));

  const dropdown = (options: typeof gymTabs, TabIcon: React.ElementType, tabLabel: UiKey, active: boolean, cls = tab, side = 'left-0') => (
    <div data-menu={tabLabel} className="relative h-full">
      {openMenu === tabLabel && (
        <div className={`popup-appear absolute bottom-full mb-4 ${side} flex flex-col items-center gap-1 bg-surface border border-peachLight rounded-2xl shadow-lg py-2 px-1 min-w-[140px]`}>
          {options.map(({ page, icon: Icon, label }) => {
            // in the app menu, any page of an app marks that app
            const isActive = state.currentPage === page || (options === appOptions && ((page === 'finance' && isFinance) || (page === 'gym' && isGym)));
            return (
              <button
                key={page}
                onClick={() => navigate(page)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  isActive ? 'text-peachDark bg-peachLight/40' : 'text-textMuted hover:text-peachDark'
                }`}
              >
                <Icon size={18} strokeWidth={isActive ? 2.5 : 1.8} />
                <span>{t(label)}</span>
              </button>
            );
          })}
        </div>
      )}
      <button aria-expanded={openMenu === tabLabel} onClick={() => setOpenMenu(v => (v === tabLabel ? '' : tabLabel))} className={cls(active)}>
        <TabIcon size={20} strokeWidth={active ? 2.5 : 1.8} />
        <span>{t(tabLabel)}</span>
      </button>
    </div>
  );

  return (
    <>
    <style>{`
      @keyframes popup-appear {
        from { opacity: 0; transform: translateY(8px) scale(0.95); }
        to   { opacity: 1; transform: translateY(0) scale(1); }
      }
      .popup-appear {
        animation: popup-appear 0.18s ease-out forwards;
        transform-origin: bottom center;
      }
    `}</style>
    <div
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-50 px-2"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
    >
      {/* blur the page content under and around the bar, fading out upward */}
      <div
        className="absolute inset-x-0 -top-3 bottom-0 pointer-events-none backdrop-blur-[5px]"
        style={{
          WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 45%)',
          maskImage: 'linear-gradient(to bottom, transparent, black 45%)',
        }}
      />
      <div className="relative">
        {/* Nav bar */}
        <div className="relative bg-cream border border-peachLight rounded-full shadow-[0_12px_32px_rgb(var(--c-navShadow)/0.32)] grid grid-cols-4 h-14 p-1.5">
          {isGym ? <>
            {dropdown(appOptions, LayoutGrid, 'nav.apps', false)}
            {gymTabs.map(item => tabButton(item))}
          </> : isFinance ? <>
            {dropdown(appOptions, LayoutGrid, 'nav.apps', false, financeTab)}
            {dropdown(overallOptions, ChartPie, 'nav.overall', overallOptions.some(o => o.page === state.currentPage), financeTab)}
            {financeTabs.map(item => tabButton(item, financeTab))}
            {dropdown(walletOptions, Wallet, 'nav.financeWallet', walletOptions.some(o => o.page === state.currentPage), financeTab, 'right-0')}
          </> : <>
          {/* Left: Home + Progress */}
          <div className="contents">
            {dropdown(homeOptions, Compass, 'nav.explore', isHomeActive)}

            <div ref={menuRef} className="relative h-full">
              {showProgress && (
                <div className="popup-appear absolute bottom-full mb-4 left-0 flex flex-col items-center gap-1 bg-white border border-peachLight rounded-2xl shadow-lg py-2 px-1 min-w-[140px]">
                  {progressOptions.map(({ page, icon: Icon, label }) => {
                    const isActive = state.currentPage === page || (page === 'fooddiary' && state.currentPage === 'sleep');
                    return (
                      <button
                        key={page}
                        onClick={() => navigate(page)}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                          isActive ? 'text-peachDark bg-peachLight/40' : 'text-textMuted hover:text-peachDark'
                        }`}
                      >
                        <Icon size={18} strokeWidth={isActive ? 2.5 : 1.8} />
                        <span>{t(label)}</span>
                        {page === 'milestones' && unfinishedMilestones > 0 && (
                          <span className="ml-auto min-w-[20px] h-5 px-1.5 bg-peachLight text-peachDark text-xs font-bold rounded-full flex items-center justify-center leading-none">
                            {unfinishedMilestones > 99 ? '99+' : unfinishedMilestones}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                onClick={() => setShowProgress(v => !v)}
                className={tab(isProgressActive)}
              >
                <Baby size={20} strokeWidth={isProgressActive ? 2.5 : 1.8} />
                <span className="max-w-full truncate">{state.babyProfile?.name?.trim() || t('nav.baby')}</span>
              </button>
            </div>
          </div>

          {/* Right tabs: AI + Settings */}
          <div className="contents">
            <button
              onClick={() => navigate('ai')}
              className={tab(state.currentPage === 'ai')}
            >
              <Sparkles size={20} strokeWidth={state.currentPage === 'ai' ? 2.5 : 1.8} />
              <span>{t('nav.ai')}</span>
            </button>

            <button
              onClick={() => navigate('settings')}
              className={tab(state.currentPage === 'settings')}
            >
              <Settings size={20} strokeWidth={state.currentPage === 'settings' ? 2.5 : 1.8} />
              <span>{t('nav.settings')}</span>
            </button>
          </div>
          </>}
        </div>
      </div>
    </div>
    </>
  );
}
