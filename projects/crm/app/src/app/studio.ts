import { indexedDbStorage, StorageService } from '@meridian/core';
import { MeridianBootstrapOptions } from '@meridian/shell';

/** The name CRM Studio brands the platform with. */
export const APPLICATION_NAME = 'Meridian CRM Studio';

/**
 * How Meridian CRM Studio boots. The CRM modules arrive in Phase 9; until then the studio shows
 * the bare platform workbench.
 */
export function studioOptions(
  storage: StorageService = indexedDbStorage('crm-studio'),
): MeridianBootstrapOptions {
  return {
    branding: { applicationName: APPLICATION_NAME },
    storage,
    modules: [],
    catalogs: ['/plugins/catalog.json'],
  };
}
