import { inject, isDevMode } from '@angular/core';
import { indexedDbStorage, StorageService } from '@meridian/core';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { optionsModule } from '@meridian/options';
import { outputModule } from '@meridian/output';
import {
  federationImporter,
  FederationPluginLoader,
  FederationRuntime,
  PLUGIN_LOADER,
  pluginsModule,
} from '@meridian/plugins';
import { RESOURCE_PROVIDER, resourcesModule, StorageResourceProvider } from '@meridian/resources';
import { MeridianBootstrapOptions } from '@meridian/shell';
import { crmActionsModule } from '@crm/actions';
import { CRM_BRANDING, crmBrandingModule } from '@crm/branding';
import { dataMemoryModule } from '@crm/data-memory';
import { dataRestModule } from '@crm/data-rest';
import { crmEditorModule } from '@crm/editor';
import { crmExplorerModule } from '@crm/explorer';
import { modelModule } from '@crm/model';
import { crmNavigatorModule } from '@crm/navigator';
import { navigatorBridgeModule } from './navigator-bridge';
import { studioModule } from './studio-module';

/** The files a new CRM Studio workspace starts with (Window › Files). */
export const SAMPLE_FILES: Readonly<Record<string, string>> = {
  '/Welcome.md':
    '# Meridian CRM Studio\n\nOpen files from the Files window. Edit, undo and save them.\n',
  '/notes/todo.txt': 'Call Acme about the renewal\nPrepare the quarterly report\n',
  '/samples/settings.json': '{"theme":"system","pageSize":50}\n',
};

/** The allow-listed plugin catalogue: the plugin server of `npm start` (tools/plugin-server.mjs). */
export const PLUGIN_CATALOGUE = 'http://localhost:4311/catalog.json';

/** The name CRM Studio brands the platform with. */
export const APPLICATION_NAME = CRM_BRANDING.applicationName;

/**
 * How Meridian CRM Studio boots: branded, persisted in its own IndexedDB database, with the
 * developer tools in development builds. Besides the shell's modules it installs the nodes,
 * explorer, output and resources modules (the Properties, Navigator, Output and Files views and
 * the document editor), with a few sample files. The CRM modules arrive in Phase 9.
 */
export function studioOptions(
  storage: StorageService = indexedDbStorage('crm-studio'),
  federation?: FederationRuntime,
): MeridianBootstrapOptions {
  return {
    branding: CRM_BRANDING,
    storage,
    debug: isDevMode(),
    modules: [
      nodesModule,
      explorerModule,
      outputModule,
      resourcesModule,
      optionsModule,
      pluginsModule,
      modelModule,
      dataMemoryModule,
      dataRestModule,
      crmExplorerModule,
      crmEditorModule,
      crmNavigatorModule,
      crmActionsModule,
      crmBrandingModule,
      navigatorBridgeModule,
      studioModule,
    ],
    providers: [
      {
        provide: RESOURCE_PROVIDER,
        useFactory: () =>
          new StorageResourceProvider(inject(StorageService), 'crm-studio.files', SAMPLE_FILES),
      },
      ...(federation
        ? [
            {
              provide: PLUGIN_LOADER,
              useValue: new FederationPluginLoader(federationImporter(federation)),
            },
          ]
        : []),
    ],
    catalogs: [PLUGIN_CATALOGUE],
  };
}
