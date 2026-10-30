import { PreferencesService } from '@meridian/core';

/** The periods, in months, that the dashboard and the Reports options panel offer. */
export const PERIOD_MONTHS: readonly number[] = [3, 6, 12, 24, 36];

/** The plugin's preferences, which the dashboard's period picker and Options › Reports edit. */
export function reportPreferences(preferences: PreferencesService) {
  const prefs = preferences.forModule('crm.reports');
  return {
    months: prefs.get('months', 12),
    includeCancelled: prefs.get('includeCancelled', false),
  };
}
