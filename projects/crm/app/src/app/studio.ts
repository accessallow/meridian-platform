import { isDevMode } from '@angular/core';
import { indexedDbStorage, StorageService } from '@meridian/core';
import { MeridianBootstrapOptions } from '@meridian/shell';
import { studioModule } from './studio-module';

/** The name CRM Studio brands the platform with. */
export const APPLICATION_NAME = 'Meridian CRM Studio';

/**
 * How Meridian CRM Studio boots: branded, persisted in its own IndexedDB database, with the
 * developer tools in development builds. The CRM modules arrive in Phase 9.
 */
export function studioOptions(
  storage: StorageService = indexedDbStorage('crm-studio'),
): MeridianBootstrapOptions {
  return {
    branding: { applicationName: APPLICATION_NAME },
    storage,
    debug: isDevMode(),
    modules: [studioModule],
    catalogs: ['/plugins/catalog.json'],
  };
}
