import { inject, isDevMode } from '@angular/core';
import { MISSION_BRANDING, missionBrandingModule } from '@mc/branding';
import { alarmsModule } from '@mc/alarms';
import { fleetModule } from '@mc/fleet';
import { globeModule } from '@mc/globe';
import { missionModelModule } from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { passesModule } from '@mc/passes';
import { proceduresModule, SAMPLE_PROCEDURES } from '@mc/procedures';
import { screensModule } from '@mc/screens';
import { simulationModule } from '@mc/simulation';
import { telemetryModule } from '@mc/telemetry';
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
import { missionModule } from './mission-module';

/**
 * The allow-listed plugin catalogue, relative to the page: a static host serves it beside the
 * application, whatever folder that is in (ADR 030).
 */
export const PLUGIN_CATALOGUE = 'plugins/catalog.json';

/** The files a new Mission Control workspace starts with (Window › Files). */
export const INITIAL_FILES: Readonly<Record<string, string>> = {
  '/Handover.md': '# Shift handover\n\nNotes for the next operator go here.\n',
  ...SAMPLE_PROCEDURES,
};

/**
 * How Mission Control boots: branded, persisted in its own IndexedDB database, with the
 * developer tools in development builds.
 */
export function missionOptions(
  storage: StorageService = indexedDbStorage('mission-control'),
  federation?: FederationRuntime,
): MeridianBootstrapOptions {
  return {
    branding: MISSION_BRANDING,
    storage,
    debug: isDevMode(),
    modules: [
      nodesModule,
      explorerModule,
      outputModule,
      resourcesModule,
      optionsModule,
      pluginsModule,
      missionModelModule,
      orbitModule,
      simulationModule,
      fleetModule,
      globeModule,
      telemetryModule,
      alarmsModule,
      passesModule,
      proceduresModule,
      screensModule,
      missionBrandingModule,
      missionModule,
    ],
    providers: [
      {
        provide: RESOURCE_PROVIDER,
        useFactory: () =>
          new StorageResourceProvider(
            inject(StorageService),
            'mission-control.files',
            INITIAL_FILES,
          ),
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
