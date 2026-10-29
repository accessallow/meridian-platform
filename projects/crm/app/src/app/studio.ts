import { isDevMode } from '@angular/core';
import { indexedDbStorage, StorageService } from '@meridian/core';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { outputModule } from '@meridian/output';
import { MeridianBootstrapOptions } from '@meridian/shell';
import { studioModule } from './studio-module';

/** The name CRM Studio brands the platform with. */
export const APPLICATION_NAME = 'Meridian CRM Studio';

/**
 * How Meridian CRM Studio boots: branded, persisted in its own IndexedDB database, with the
 * developer tools in development builds. Besides the shell's modules it installs the nodes,
 * explorer and output modules (the Properties, Navigator and Output views). The CRM modules
 * arrive in Phase 9.
 */
export function studioOptions(
  storage: StorageService = indexedDbStorage('crm-studio'),
): MeridianBootstrapOptions {
  return {
    branding: { applicationName: APPLICATION_NAME },
    storage,
    debug: isDevMode(),
    modules: [nodesModule, explorerModule, outputModule, studioModule],
    catalogs: ['/plugins/catalog.json'],
  };
}
