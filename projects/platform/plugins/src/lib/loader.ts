import { InjectionToken } from '@angular/core';
import { ModuleDescriptor } from '@meridian/core';
import { matchesIntegrity, PluginEntry } from './catalog';

/**
 * Loads a plugin's code and returns its module descriptor. The default is
 * {@link FederationPluginLoader}; tests and other module systems provide their own (ADR 004).
 */
export interface PluginLoader {
  load(entry: PluginEntry): Promise<ModuleDescriptor>;
}

/** Whether `value` looks like a module descriptor. */
export function isModuleDescriptor(value: unknown): value is ModuleDescriptor {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<ModuleDescriptor>;
  return typeof v.id === 'string' && typeof v.version === 'string';
}

/** Fetches a URL's bytes. Replaced in tests. */
export type Fetcher = (url: string) => Promise<ArrayBuffer>;

const defaultFetch: Fetcher = async (url) => {
  const response = await fetch(url, { cache: 'no-cache', credentials: 'omit' });
  if (!response.ok) throw new Error(`${url} answered ${String(response.status)}.`);
  return response.arrayBuffer();
};

/** Imports a remote's exposed module, given the remote's name from its `remoteEntry.json`. */
export type RemoteImporter = (entry: PluginEntry, remoteName: string) => Promise<unknown>;

/** The part of Native Federation's `initFederation()` result the loader uses. */
export interface FederationRuntime {
  initRemoteEntry(
    remoteEntryUrl: string,
    remote?: { readonly name?: string; readonly integrity?: string },
  ): Promise<{ loadRemoteModule(remoteName: string, exposedModule: string): Promise<unknown> }>;
}

/**
 * Imports through the host's own federation runtime: pass the result of `initFederation()`
 * from the application's `main.ts`. The platform libraries are shared bundles with their own copy
 * of the federation helpers, so they must not use the module-level `loadRemoteModule`.
 */
export function federationImporter(federation: FederationRuntime): RemoteImporter {
  return async (entry, remoteName) => {
    const runtime = await federation.initRemoteEntry(entry.remoteEntry, { name: remoteName });
    return runtime.loadRemoteModule(remoteName, entry.exposedModule);
  };
}

const noRuntime: RemoteImporter = (entry) =>
  Promise.reject(
    new Error(
      `Cannot load ${entry.id}: no federation runtime. Provide PLUGIN_LOADER with ` +
        '`new FederationPluginLoader(federationImporter(await initFederation(…)))`.',
    ),
  );

/**
 * Verifies the remote entry against the catalogue's integrity hash, then loads the exposed
 * module with Native Federation. The module's `plugin` export (or its default export) must be
 * the module descriptor, with the catalogue entry's id and version. Angular, the CDK, RxJS and
 * the `@meridian/*` libraries resolve to the host's shared singletons.
 */
export class FederationPluginLoader implements PluginLoader {
  constructor(
    private readonly importRemote: RemoteImporter = noRuntime,
    private readonly fetchBytes: Fetcher = defaultFetch,
  ) {}

  async load(entry: PluginEntry): Promise<ModuleDescriptor> {
    const bytes = await this.fetchBytes(entry.remoteEntry);
    if (!(await matchesIntegrity(bytes, entry.integrity))) {
      throw new Error(`The remote entry of ${entry.id} does not match its integrity hash.`);
    }
    const manifest = JSON.parse(new TextDecoder().decode(bytes)) as { name?: unknown };
    if (typeof manifest.name !== 'string') {
      throw new Error(`The remote entry of ${entry.id} has no name.`);
    }
    const loaded = (await this.importRemote(entry, manifest.name)) as {
      plugin?: unknown;
      default?: unknown;
    };
    const descriptor = loaded.plugin ?? loaded.default;
    if (!isModuleDescriptor(descriptor)) {
      throw new Error(`${entry.id} does not export a module descriptor as "plugin".`);
    }
    if (descriptor.id !== entry.id || descriptor.version !== entry.version) {
      throw new Error(
        `${entry.id} ${entry.version} loaded module ${descriptor.id} ${descriptor.version}.`,
      );
    }
    return descriptor;
  }
}

/** The plugin loader. */
export const PLUGIN_LOADER = new InjectionToken<PluginLoader>('PLUGIN_LOADER', {
  providedIn: 'root',
  factory: () => new FederationPluginLoader(),
});
