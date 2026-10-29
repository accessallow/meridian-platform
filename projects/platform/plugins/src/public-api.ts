/*
 * Public API surface of @meridian/plugins.
 */

export { PLUGIN_MANAGER_VIEW_ID, pluginsAction, pluginsModule } from './lib/plugins-module';
export {
  integrityOf,
  matchesIntegrity,
  normaliseUrl,
  readCatalogue,
  type CatalogueReadResult,
  type PluginEntry,
  type PluginLicence,
} from './lib/catalog';
export {
  federationImporter,
  FederationPluginLoader,
  isModuleDescriptor,
  PLUGIN_LOADER,
  type Fetcher,
  type FederationRuntime,
  type PluginLoader,
  type RemoteImporter,
} from './lib/loader';
export {
  CATALOGUE_FETCH,
  PluginService,
  type InstalledPlugin,
  type InstallPlan,
} from './lib/plugin-service';
