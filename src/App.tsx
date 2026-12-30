import { useEffect } from 'react';
import { AppProvider } from './context/AppContext.tsx';
import { LanguageProvider } from './i18n/LanguageProvider';
import { useApp } from './context/appStateContext';
import { AppShell } from './components/layout/AppShell';
import { OnboardingScreen } from './screens/Onboarding/OnboardingScreen';
import { TodayScreen } from './screens/Today/TodayScreen';
import { MilestonesScreen } from './screens/Milestones/MilestonesScreen';
import { InsightsScreen } from './screens/Insights/InsightsScreen';
import { SettingsScreen } from './screens/Settings/SettingsScreen';
import { BabyProfileScreen } from './screens/BabyProfile/BabyProfileScreen';
import { GrowthScreen } from './screens/Growth/GrowthScreen';
import { AIScreen } from './screens/AI/AIScreen';
import { DiaryScreen } from './screens/Diary/DiaryScreen';
import { FoodScreen } from './screens/Food/FoodScreen';
import { DietScreen } from './screens/Gym/DietScreen';
import { SoonScreen } from './screens/Gym/SoonScreen';
import { WorkoutScreen } from './screens/Gym/WorkoutScreen';
import { BankScreen } from './screens/Finance/BankScreen';
import { StockScreen } from './screens/Finance/StockScreen';
import { RsuScreen } from './screens/Finance/RsuScreen';
import { TrustScreen } from './screens/Finance/TrustScreen';
import { OverallScreen } from './screens/Finance/OverallScreen';
import { OverdueBanner } from './components/banners/OverdueBanner';
import { FoodDiaryBanner } from './components/banners/FoodDiaryBanner';
import { ProfileUpdateBanner } from './components/banners/ProfileUpdateBanner';
import { WonderWeekCalendar } from './components/milestones/WonderWeekCalendar';
import { milestones } from './data/weeklyDevelopment';
import { isOverdue } from './lib/milestones';
import { useBabyAge } from './hooks/useBabyAge';
import { useCloudSync } from './hooks/useCloudSync';
import { APPLIED_EVENT } from './lib/cloudSync';
import { prefetchPrices } from './lib/financeStock';
import { DEFAULT_EDD } from './constants/babyDefaults';

function AppContent() {
  const { state, dispatch } = useApp();
  useCloudSync();
  const { currentWeek } = useBabyAge(state.babyProfile?.birthDate ?? null);
  const achieved = new Set(state.achievedMilestones);
  const skipped = new Set(state.skippedMilestones);
  const overdueCount = milestones.filter(m => isOverdue(m, currentWeek, achieved, skipped)).length;

  useEffect(() => {
    if (!state.babyProfile && state.currentPage !== 'onboarding') {
      dispatch({ type: 'SET_PAGE', payload: 'onboarding' });
    }
  }, [dispatch, state.babyProfile, state.currentPage]);

  // on open, after a cloud sync, and on coming back (maybe a new day); cached ones cost no call
  useEffect(() => {
    prefetchPrices();
    window.addEventListener(APPLIED_EVENT, prefetchPrices);
    document.addEventListener('visibilitychange', prefetchPrices);
    return () => {
      window.removeEventListener(APPLIED_EVENT, prefetchPrices);
      document.removeEventListener('visibilitychange', prefetchPrices);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [state.currentPage]);

  if (!state.babyProfile || state.currentPage === 'onboarding') {
    return <OnboardingScreen />;
  }

  if (state.currentPage === 'ai') {
    return <AIScreen />;
  }

  const pages: Record<string, React.ReactNode> = {
    today: <TodayScreen />,
    milestones: <MilestonesScreen />,
    insights: <InsightsScreen />,
    food: <FoodScreen />,
    finance: <OverallScreen view="assets" />,
    financeIncome: <OverallScreen view="income" />,
    financeEvents: <OverallScreen view="events" />,
    bank: <BankScreen />,
    stock: <StockScreen />,
    rsu: <RsuScreen />,
    unitTrust: <TrustScreen />,
    gym: <SoonScreen title="nav.overall" />,
    diet: <DietScreen />,
    workout: <WorkoutScreen />,
    growth: <GrowthScreen />,
    fooddiary: <DiaryScreen />, // food diary and sleep diary share one page
    sleep: <DiaryScreen />,
    settings: <SettingsScreen />,
    babyprofile: <BabyProfileScreen />,
    wonderweek: state.babyProfile ? (
      <WonderWeekCalendar eddDate={state.babyProfile.edd ?? DEFAULT_EDD} />
    ) : null,
  };

  return (
    <AppShell>
      <div className="absolute top-4 left-4 right-4 z-40 flex flex-col gap-2">
        {state.currentPage !== 'milestones' && (
          <OverdueBanner
            count={overdueCount}
            babyName={state.babyProfile?.name ?? ''}
            onNavigate={() => dispatch({ type: 'SET_PAGE', payload: 'milestones' })}
          />
        )}
        {state.currentPage !== 'fooddiary' && (
          <FoodDiaryBanner
            show={!state.foodEntries.some(e => e.date === new Date().toISOString().split('T')[0])}
            babyName={state.babyProfile?.name ?? ''}
            onNavigate={() => dispatch({ type: 'SET_PAGE', payload: 'fooddiary' })}
          />
        )}
        {state.currentPage !== 'babyprofile' && (
          <ProfileUpdateBanner
            birthDate={state.babyProfile.birthDate}
            babyName={state.babyProfile?.name ?? ''}
            onNavigate={() => dispatch({ type: 'SET_PAGE', payload: 'babyprofile' })}
          />
        )}
      </div>
      {pages[state.currentPage] ?? <TodayScreen />}
    </AppShell>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </LanguageProvider>
  );
}
