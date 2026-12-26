import { computed, inject, Injectable, Signal, signal, untracked } from '@angular/core';
import { Logger, LogService } from '../logging/log-service';
import { StorageService } from '../storage/storage-service';
import {
  LayerDefinition,
  LayerEntry,
  registryPath,
  ResolvedEntry,
  USER_CONTRIBUTOR,
} from './layer';
import { UserOverlay } from './user-overlay';

/** A live view of one registry folder. */
export interface ContributionFolder {
  readonly path: string;
  /** Visible entries: merged, ordered by position (or the user's order), hidden ones removed, links resolved. */
  readonly entries: Signal<readonly ResolvedEntry[]>;
  /** Names of the direct subfolders, ordered like the entries of the same id, then alphabetically. */
  readonly subfolders: Signal<readonly string[]>;
}

interface MergedEntry {
  readonly id: string;
  readonly folder: string;
  position: number | undefined;
  attrs: Readonly<Record<string, unknown>>;
  ref: string | undefined;
  instanceSource: LayerEntry | null;
  instanceContributor: string | null;
  readonly contributors: string[];
  readonly firstIndex: number;
}

/**
 * The merged configuration tree of all enabled modules: the System FileSystem equivalent.
 *
 * Each enabled module adds its {@link LayerDefinition}. Folders are live: `folder(path).entries()`
 * is a signal that updates as modules are enabled and disabled and as the user customises the
 * {@link UserOverlay}. Entry attributes are plain data, readable without loading code. Instances
 * are created lazily on first request.
 *
 * Merge rules: entries with the same id in a folder merge, attributes shallowly and in module
 * order, and the later contributor's `position`, `ref` and `instance` win. `hidden` ids are removed.
 * Links (`ref`) take the target's attributes and instance, overridden by their own attributes.
 * Ordering is by ascending position, then contribution order; unpositioned entries come last.
 */
@Injectable()
export class ContributionRegistry {
  private readonly logger = inject(LogService).forSource('meridian.registry');
  private readonly layers = signal<readonly { source: string; layer: LayerDefinition }[]>([]);
  private readonly folders = new Map<string, Folder>();
  private readonly store = new InstanceStore(this.logger);
  private readonly reportedRefs = new Set<string>();

  /** The user's customisations. */
  readonly overlay = new UserOverlay(inject(StorageService), this.logger);

  /** Every folder path that has content, including ancestors, sorted. */
  readonly paths: Signal<readonly string[]> = computed(() => {
    const paths = new Set<string>();
    const add = (path: string) => {
      const parts = path.split('/');
      for (let i = 1; i <= parts.length; i++) paths.add(parts.slice(0, i).join('/'));
    };
    for (const { layer } of this.layers()) Object.keys(layer).forEach(add);
    Object.keys(this.overlay.data()).forEach(add);
    paths.delete('');
    return [...paths].sort();
  });

  /** Sources (module ids) whose layers are merged, in merge order. */
  readonly sources: Signal<readonly string[]> = computed(() => this.layers().map((l) => l.source));

  /** Adds (or replaces) the layer of `source`, usually a module id. Later sources win merges. */
  addLayer(source: string, layer: LayerDefinition): void {
    const normalized: Record<string, LayerEntry[]> = {};
    for (const [path, entries] of Object.entries(layer)) {
      (normalized[registryPath(path)] ??= []).push(...entries);
    }
    this.layers.update((layers) => [
      ...layers.filter((l) => l.source !== source),
      { source, layer: normalized },
    ]);
  }

  /** Removes the layer of `source`. Its entries disappear from every folder. */
  removeLayer(source: string): void {
    this.layers.update((layers) => layers.filter((l) => l.source !== source));
  }

  /** The folder at `path`. Folders exist implicitly; an unknown one is simply empty. */
  folder(path: string): ContributionFolder {
    return this.folderAt(registryPath(path));
  }

  /** The visible entry at `path` (`folder/id`), or `null`. Reads signals. */
  entry(path: string): ResolvedEntry | null {
    const { folder, id } = splitPath(path);
    return (
      this.folderAt(folder)
        .entries()
        .find((e) => e.id === id) ?? null
    );
  }

  private folderAt(path: string): Folder {
    let folder = this.folders.get(path);
    if (!folder) {
      folder = new Folder(
        path,
        () => this.merge(path),
        (merged) => this.resolve(merged, new Set()),
        this.paths,
      );
      this.folders.set(path, folder);
    }
    return folder;
  }

  /** Merges the contributions to `folder`, before links are resolved. */
  private merge(folder: string): MergedEntry[] {
    const overlay = this.overlay.folder(folder);
    const contributions: { source: string; entry: LayerEntry }[] = [];
    for (const { source, layer } of this.layers()) {
      for (const entry of layer[folder] ?? []) contributions.push({ source, entry });
    }
    for (const entry of overlay.added ?? [])
      contributions.push({ source: USER_CONTRIBUTOR, entry });

    const hidden = new Set(overlay.hidden);
    const byId = new Map<string, MergedEntry>();
    contributions.forEach(({ source, entry }, index) => {
      for (const id of entry.hidden ?? []) if (id !== entry.id) hidden.add(id);
      if (isHidingMarker(entry)) return;
      let merged = byId.get(entry.id);
      if (!merged) {
        merged = {
          id: entry.id,
          folder,
          position: undefined,
          attrs: {},
          ref: undefined,
          instanceSource: null,
          instanceContributor: null,
          contributors: [],
          firstIndex: index,
        };
        byId.set(entry.id, merged);
      }
      if (entry.position !== undefined) merged.position = entry.position;
      if (entry.ref !== undefined) merged.ref = registryPath(entry.ref);
      if (entry.instance) {
        merged.instanceSource = entry;
        merged.instanceContributor = source;
      }
      if (entry.attrs) merged.attrs = { ...merged.attrs, ...entry.attrs };
      if (!merged.contributors.includes(source)) merged.contributors.push(source);
    });
    for (const [id, attrs] of Object.entries(overlay.attrs ?? {})) {
      const merged = byId.get(id);
      if (!merged) continue;
      merged.attrs = { ...merged.attrs, ...attrs };
      if (!merged.contributors.includes(USER_CONTRIBUTOR))
        merged.contributors.push(USER_CONTRIBUTOR);
    }

    const rank = new Map((overlay.order ?? []).map((id, i) => [id, i]));
    return [...byId.values()]
      .filter((m) => !hidden.has(m.id))
      .sort(
        (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || byPosition(a, b),
      );
  }

  /** Resolves a merged entry, following links. `null` for a broken or cyclic link. */
  private resolve(merged: MergedEntry, visited: ReadonlySet<string>): Entry | null {
    if (merged.ref === undefined) {
      return new Entry(merged, merged.attrs, null, merged, this.store);
    }
    const path = joinPath(merged.folder, merged.id);
    const cycle = visited.has(merged.ref) || merged.ref === path;
    let resolved: Entry | null = null;
    if (!cycle) {
      const { folder, id } = splitPath(merged.ref);
      const target = this.folderAt(folder)
        .merged()
        .find((m) => m.id === id);
      if (target) resolved = this.resolve(target, new Set([...visited, path]));
    }
    if (!resolved) {
      this.reportBrokenRef(path, merged.ref, cycle);
      return null;
    }
    return new Entry(
      merged,
      { ...resolved.attrs, ...merged.attrs },
      merged.ref,
      resolved,
      this.store,
    );
  }

  private reportBrokenRef(path: string, ref: string, cycle: boolean): void {
    const id = `${path}->${ref}`;
    if (this.reportedRefs.has(id)) return;
    this.reportedRefs.add(id);
    this.logger.warn(
      cycle
        ? `Registry link "${path}" is part of a link cycle through "${ref}", so it is not shown.`
        : `Registry link "${path}" points to "${ref}", which does not exist or is hidden, so it is not shown.`,
    );
  }
}

/** Creates each layer entry's instance at most once and remembers it. */
class InstanceStore {
  private readonly pending = new WeakMap<LayerEntry, Promise<unknown>>();
  private readonly loaded = new WeakMap<LayerEntry, { readonly value: unknown }>();

  constructor(private readonly logger: Logger) {}

  instanceOf(source: LayerEntry): Promise<unknown> {
    const cached = this.pending.get(source);
    if (cached) return cached;
    const factory = source.instance;
    if (!factory)
      return Promise.reject(new Error(`Registry entry "${source.id}" has no instance.`));
    let produced: unknown;
    try {
      produced = untracked(factory);
    } catch (error) {
      this.logger.error(`Creating the instance of "${source.id}" failed.`, error);
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    if (!(produced instanceof Promise)) {
      this.loaded.set(source, { value: produced });
      const promise = Promise.resolve(produced);
      this.pending.set(source, promise);
      return promise;
    }
    const promise = produced.then(
      (value: unknown) => {
        this.loaded.set(source, { value });
        return value;
      },
      (error: unknown) => {
        // Forget the failure so that a later request can retry, e.g. after a network error.
        this.pending.delete(source);
        this.logger.error(`Loading the instance of "${source.id}" failed.`, error);
        throw error;
      },
    );
    this.pending.set(source, promise);
    return promise;
  }

  loadedInstanceOf(source: LayerEntry): unknown {
    return this.loaded.get(source)?.value;
  }
}

class Folder implements ContributionFolder {
  readonly merged: Signal<MergedEntry[]>;
  readonly entries: Signal<readonly ResolvedEntry[]>;
  readonly subfolders: Signal<readonly string[]>;

  constructor(
    readonly path: string,
    merge: () => MergedEntry[],
    resolve: (merged: MergedEntry) => Entry | null,
    paths: Signal<readonly string[]>,
  ) {
    this.merged = computed(merge);
    this.entries = computed(() => this.merged().flatMap((m) => resolve(m) ?? []), {
      equal: sameEntries,
    });
    this.subfolders = computed(() => {
      const prefix = path ? `${path}/` : '';
      const names = new Set(
        paths()
          .filter((p) => p.startsWith(prefix) && p.length > prefix.length)
          .map((p) => p.slice(prefix.length).split('/')[0] ?? ''),
      );
      const ordered = this.entries()
        .map((e) => e.id)
        .filter((id) => names.has(id));
      const rest = [...names].filter((n) => !ordered.includes(n)).sort();
      return [...ordered, ...rest];
    });
  }
}

class Entry implements ResolvedEntry {
  readonly id: string;
  readonly folder: string;
  readonly path: string;
  readonly position: number | undefined;
  readonly contributors: readonly string[];
  readonly hasInstance: boolean;
  /** The layer entry whose factory creates the instance (the link target's, for links). */
  readonly instanceSource: LayerEntry | null;
  readonly instanceContributor: string | null;

  constructor(
    merged: MergedEntry,
    readonly attrs: Readonly<Record<string, unknown>>,
    readonly ref: string | null,
    from: Pick<MergedEntry, 'instanceSource' | 'instanceContributor'>,
    private readonly store: InstanceStore,
  ) {
    this.id = merged.id;
    this.folder = merged.folder;
    this.path = joinPath(merged.folder, merged.id);
    this.position = merged.position;
    this.contributors = [...merged.contributors];
    this.instanceSource = from.instanceSource;
    this.instanceContributor = from.instanceContributor;
    this.hasInstance = from.instanceSource !== null;
  }

  instance(): Promise<unknown> {
    return this.instanceSource
      ? this.store.instanceOf(this.instanceSource)
      : Promise.reject(new Error(`Registry entry "${this.path}" has no instance.`));
  }

  loadedInstance(): unknown {
    return this.instanceSource ? this.store.loadedInstanceOf(this.instanceSource) : undefined;
  }
}

/** An entry that only hides others (`{ id, hidden }`) is a marker and is not listed. */
function isHidingMarker(entry: LayerEntry): boolean {
  return (
    entry.hidden !== undefined &&
    entry.ref === undefined &&
    entry.attrs === undefined &&
    entry.instance === undefined &&
    entry.position === undefined
  );
}

function byPosition(a: MergedEntry, b: MergedEntry): number {
  if (a.position !== undefined && b.position !== undefined) {
    return a.position - b.position || a.firstIndex - b.firstIndex;
  }
  if (a.position !== undefined) return -1;
  if (b.position !== undefined) return 1;
  return a.firstIndex - b.firstIndex;
}

function joinPath(folder: string, id: string): string {
  return folder ? `${folder}/${id}` : id;
}

function splitPath(path: string): { folder: string; id: string } {
  const normalized = registryPath(path);
  const slash = normalized.lastIndexOf('/');
  return slash === -1
    ? { folder: '', id: normalized }
    : { folder: normalized.slice(0, slash), id: normalized.slice(slash + 1) };
}

function sameEntries(a: readonly ResolvedEntry[], b: readonly ResolvedEntry[]): boolean {
  return a.length === b.length && a.every((x, i) => sameEntry(x, b[i]));
}

function sameEntry(a: ResolvedEntry, b: ResolvedEntry | undefined): boolean {
  if (!b) return false;
  return (
    a.path === b.path &&
    a.position === b.position &&
    a.ref === b.ref &&
    a.contributors.join() === b.contributors.join() &&
    (a as Entry).instanceSource === (b as Entry).instanceSource &&
    shallowEqual(a.attrs, b.attrs)
  );
}

function shallowEqual(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>,
): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.is(a[k], b[k]));
}
