import { Hammer } from 'lucide-react';
import { useLang } from '../../i18n/langContext';
import type { UiKey } from '../../i18n/ui';
import { EmptyState } from '../../components/shared/EmptyState';

// ponytail: placeholder for unbuilt Gym and Finance pages, replace with the real screens
export function SoonScreen({ title }: { title: UiKey }) {
  const { t } = useLang();
  return (
    <div className="fade-in px-4 pt-6">
      <h1 className="text-2xl font-extrabold text-app-text">{t(title)}</h1>
      <EmptyState Icon={Hammer} title={t('gym.soon')} />
    </div>
  );
}
