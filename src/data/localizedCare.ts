import type { Lang } from '../i18n/langContext';
import type { CareTips } from '../types';
import { getCareTips, getSoothingLabel } from './careTips';
import { getCareTipsVi, getSoothingLabelVi } from './vi/careTips';

export function getLocalizedCareTips(week: number, lang: Lang): CareTips {
  return lang === 'vi' ? getCareTipsVi(week) : getCareTips(week);
}

export function getLocalizedSoothingLabel(week: number, lang: Lang): string {
  return lang === 'vi' ? getSoothingLabelVi(week) : getSoothingLabel(week);
}
