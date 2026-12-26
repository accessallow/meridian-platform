import {
  computed,
  inject,
  Injectable,
  InjectionToken,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import {
  compareVersions,
  I18nService,
  LogService,
  ModuleDescriptor,
  ModuleManager,
  parseVersion,
  PLUGIN_CATALOGS,
  satisfies,
  StorageService,
} from '@meridian/core';
import { normaliseUrl, PluginEntry, readCatalogue } from './catalog';
import { PLUGIN_LOADER } from './loader';

/** Fetches and parses a catalogue's JSON. Replaced in tests. */
export const CATALOGUE_FETCH = new InjectionToken<(url: string) => Promise<unknown>>(
  'CATALOGUE_FETCH',
  {
    providedIn: 'root',
    factory: () => async (url: string) => {
      const response = await fetch(url, { cache: 'no-cache', credentials: 'omit' });
      if (!response.ok) throw new Error(`${url} answered ${String(response.status)}.`);
      return response.json() as Promise<unknown>;
    },
  },
);

/** A plugin the user installed: what is needed to load it again at startup. */
export type InstalledPlugin = PluginEntry;

/** What installing a plugin would do. */
export interface InstallPlan {
  /** The plugins to install, dependencies first. */
  readonly plugins: readonly PluginEntry[];
  /** Installed modules that would be enabled because a plugin needs them. */
  readonly enables: readonly string[];
  /** Why the plan cannot be carried out, for example a missing dependency. */
  readonly problems: readonly string[];
}

const NAMESPACE = 'meridian.plugins';
const INSTALLED_KEY = 'installed';

function newer(a: string, b: string): boolean {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  return va !== null && vb !== null && compareVersions(va, vb) > 0;
}

/**
 * The update centre: reads the allow-listed catalogues, installs, updates, enables, disables and
 * uninstalls plugins through the module system, and remembers what is installed so the next
 * startup loads it again.
 */
@Injectable({ providedIn: 'root' })
export class PluginService {
  private readonly modules = inject(ModuleManager);
  private readonly storage = inject(StorageService);
  private readonly loader = inject(PLUGIN_LOADER);
  private readonly fetchCatalogue = inject(CATALOGUE_FETCH);
  private readonly logger = inject(LogService).forSource('meridian.plugins');
  private readonly i18n = inject(I18nService);
  private readonly allowed = inject(PLUGIN_CATALOGS).map((url) =>
    normaliseUrl(url, globalThis.location.href),
  );
  private readonly catalogueEntries = signal<readonly PluginEntry[]>([]);
  private readonly installedEntries = signal<readonly InstalledPlugin[]>([]);
  private readonly catalogueProblems = signal<readonly string[]>([]);
  private readonly refreshing = signal(false);
  private readonly failures = signal<ReadonlyMap<string, string>>(new Map());

  /** The allow-listed catalogue URLs. */
  readonly catalogues: readonly string[] = this.allowed;
  /** Every entry of every catalogue, newest version of each id. */
  readonly entries: Signal<readonly PluginEntry[]> = this.catalogueEntries.asReadonly();
  /** The installed plugins. */
  readonly installed: Signal<readonly InstalledPlugin[]> = this.installedEntries.asReadonly();
  /** Catalogue entries that were skipped, and why. */
  readonly problems: Signal<readonly string[]> = this.catalogueProblems.asReadonly();
  /** Whether the catalogues are being read. */
  readonly loading: Signal<boolean> = this.refreshing.asReadonly();
  /** Plugins whose code failed to load at startup, by id. */
  readonly loadFailures: Signal<ReadonlyMap<string, string>> = this.failures.asReadonly();

  /** Catalogue entries that are not installed. */
  readonly available: Signal<readonly PluginEntry[]> = computed(() => {
    const installed = new Set(this.installed().map((p) => p.id));
    return this.entries().filter((e) => !installed.has(e.id) && !this.modules.descriptor(e.id));
  });

  /**
   * The application's own modules that the user may enable or disable: every installed module
   * that is not a platform module (`meridian.*`), not a library (autoload or eager) and not a
   * plugin. They show in the Installed tab, without Uninstall.
   */
  readonly bundled: Signal<readonly PluginEntry[]> = computed(() => {
    const plugins = new Set(this.installed().map((p) => p.id));
    return this.modules
      .modules()
      .map((m) => m.descriptor)
      .filter(
        (d) =>
          !d.id.startsWith('meridian.') &&
          (d.activation ?? 'regular') === 'regular' &&
          !plugins.has(d.id),
      )
      .map((d) => ({
        id: d.id,
        version: d.version,
        displayName: this.i18n.format(d.displayName),
        description: d.description ? this.i18n.format(d.description) : '',
        licence: { name: 'Bundled' },
        dependencies: d.dependencies ?? {},
        remoteEntry: '',
        exposedModule: '',
        integrity: '',
        catalogue: '',
      }));
  });

  /** Catalogue entries newer than the installed version. */
  readonly updates: Signal<readonly PluginEntry[]> = computed(() =>
    this.installed().flatMap((installed) => {
      const entry = this.entries().find((e) => e.id === installed.id);
      return entry && newer(entry.version, installed.version) ? [entry] : [];
    }),
  );

  /** Reads every allow-listed catalogue. */
  async refresh(): Promise<void> {
    this.refreshing.set(true);
    const problems: string[] = [];
    const byId = new Map<string, PluginEntry>();
    try {
      for (const url of this.allowed) {
        try {
          const result = readCatalogue(await this.fetchCatalogue(url), url);
          problems.push(...result.problems);
          for (const entry of result.entries) {
            const existing = byId.get(entry.id);
            if (!existing || newer(entry.version, existing.version)) byId.set(entry.id, entry);
          }
        } catch (error) {
          problems.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } finally {
      this.catalogueEntries.set([...byId.values()]);
      this.catalogueProblems.set(problems);
      this.refreshing.set(false);
    }
  }

  /**
   * What installing `id` would do: which catalogue plugins come along, which installed modules
   * get enabled, and what cannot be satisfied.
   */
  plan(id: string): InstallPlan {
    const plugins: PluginEntry[] = [];
    const enables = new Set<string>();
    const problems: string[] = [];
    const visit = (pluginId: string, range: string | null, trail: readonly string[]) => {
      if (trail.includes(pluginId)) {
        problems.push(`Circular dependency: ${[...trail, pluginId].join(' → ')}.`);
        return;
      }
      if (plugins.some((p) => p.id === pluginId)) return;
      const known = this.modules.descriptor(pluginId);
      if (known && trail.length > 0) {
        if (range && !satisfies(known.version, range)) {
          problems.push(`${pluginId} ${known.version} is installed, but ${range} is needed.`);
        } else if (!this.modules.isEnabled(pluginId)) {
          enables.add(pluginId);
        }
        return;
      }
      const entry = untracked(this.entries).find((e) => e.id === pluginId);
      if (!entry) {
        const needed = range ? `${pluginId} ${range}` : pluginId;
        problems.push(
          trail.length
            ? `${trail.at(-1) ?? ''} needs ${needed}, which is not available.`
            : `${pluginId} is not in any catalogue.`,
        );
        return;
      }
      if (range && !satisfies(entry.version, range)) {
        problems.push(
          `${trail.at(-1) ?? ''} needs ${pluginId} ${range}, but the catalogue has ${entry.version}.`,
        );
        return;
      }
      for (const [dependency, depRange] of Object.entries(entry.dependencies)) {
        visit(dependency, depRange, [...trail, pluginId]);
      }
      plugins.push(entry);
    };
    visit(id, null, []);
    return { plugins, enables: [...enables], problems };
  }

  /**
   * Installs and enables what {@link plan} lists: verifies and loads each plugin's code,
   * installs the modules and enables them. Reports progress per plugin.
   */
  async install(
    id: string,
    onProgress: (message: string, fraction: number) => void = () => undefined,
  ): Promise<void> {
    const plan = this.plan(id);
    if (plan.problems.length) throw new Error(plan.problems.join(' '));
    const descriptors = [];
    for (const [i, entry] of plan.plugins.entries()) {
      onProgress(`Loading ${entry.displayName} ${entry.version}…`, i / (plan.plugins.length + 1));
      descriptors.push(await this.loader.load(entry));
    }
    onProgress('Enabling…', plan.plugins.length / (plan.plugins.length + 1));
    this.modules.install(...descriptors);
    const result = await this.modules.enable(...plan.plugins.map((p) => p.id), ...plan.enables);
    await this.remember([
      ...untracked(this.installedEntries).filter((p) => !plan.plugins.some((n) => n.id === p.id)),
      ...plan.plugins,
    ]);
    if (result.failed.length) {
      throw new Error(`Could not enable ${result.failed.join(', ')}.`);
    }
  }

  /** Disables and removes a plugin (and disables the modules that need it). */
  async uninstall(id: string): Promise<boolean> {
    const result = await this.modules.uninstall(id);
    if (!result.applied) return false;
    await this.remember(untracked(this.installedEntries).filter((p) => p.id !== id));
    return true;
  }

  /** Enables an installed plugin. */
  async enable(id: string): Promise<void> {
    await this.modules.enable(id);
  }

  /** Disables an installed plugin. Resolves with whether it was disabled. */
  async disable(id: string): Promise<boolean> {
    return (await this.modules.disable(id)).applied;
  }

  /** Replaces an installed plugin with the catalogue's newer version, keeping it enabled. */
  async update(id: string): Promise<void> {
    const entry = untracked(this.entries).find((e) => e.id === id);
    if (!entry) throw new Error(`${id} is not in any catalogue.`);
    const descriptor = await this.loader.load(entry);
    const wasEnabled = this.modules.isEnabled(id);
    const dependents = (await this.modules.disable(id)).toDisable;
    this.modules.install(descriptor);
    if (wasEnabled) await this.modules.enable(...new Set([id, ...dependents]));
    await this.remember(untracked(this.installedEntries).map((p) => (p.id === id ? entry : p)));
  }

  /**
   * Loads the installed plugins again and lets the module system enable them (or keep them
   * disabled, as the user chose). The plugins module runs it at startup.
   *
   * When the files of a plugin were published anew, the hash from the day of the installation no
   * longer fits. Its catalogue is asked for the present entry, which is as trusted as the first.
   */
  async restore(): Promise<void> {
    const stored = await this.storage.get(NAMESPACE, INSTALLED_KEY);
    const records = Array.isArray(stored) ? (stored as InstalledPlugin[]) : [];
    const allowed = records.filter((r) => this.allowed.includes(r.catalogue));
    this.installedEntries.set(allowed);
    const descriptors = [];
    const failures = new Map<string, string>();
    const replaced = new Map<string, PluginEntry>();
    for (const record of allowed) {
      try {
        const { descriptor, entry } = await this.loadInstalled(record);
        descriptors.push(descriptor);
        if (entry !== record) replaced.set(entry.id, entry);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.set(record.id, message);
        this.logger.error(`Could not load the plugin ${record.id}.`, error);
      }
    }
    this.failures.set(failures);
    if (replaced.size) await this.remember(allowed.map((r) => replaced.get(r.id) ?? r));
    if (descriptors.length) {
      this.modules.install(...descriptors);
      await this.modules.refresh();
    }
  }

  /** Loads an installed plugin as it was installed, or else as its catalogue lists it now. */
  private async loadInstalled(
    record: InstalledPlugin,
  ): Promise<{ readonly descriptor: ModuleDescriptor; readonly entry: InstalledPlugin }> {
    try {
      return { descriptor: await this.loader.load(record), entry: record };
    } catch (error) {
      if (!untracked(this.entries).length) await this.refresh();
      const entry = untracked(this.entries).find(
        (e) => e.id === record.id && e.catalogue === record.catalogue,
      );
      if (!entry || entry.integrity === record.integrity) throw error;
      this.logger.info(`${record.id} was published anew; loading ${entry.version}.`);
      return { descriptor: await this.loader.load(entry), entry };
    }
  }

  private async remember(installed: readonly InstalledPlugin[]): Promise<void> {
    this.installedEntries.set(installed);
    await this.storage.set(NAMESPACE, INSTALLED_KEY, installed);
  }
}
