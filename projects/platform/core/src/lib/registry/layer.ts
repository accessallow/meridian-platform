/**
 * A module's contribution to the {@link ContributionRegistry}: folder paths (such as
 * `'Menu/File'`) mapped to the entries the module adds there. The equivalent of a NetBeans
 * `layer.xml`.
 */
export type LayerDefinition = Readonly<Record<string, readonly LayerEntry[]>>;

/** One entry in a registry folder. */
export interface LayerEntry {
  /** Unique within its folder. Entries with the same id from several modules are merged. */
  readonly id: string;
  /** Sort order within the folder, ascending. Entries without a position come last. */
  readonly position?: number;
  /** Ids of entries in this folder to hide (NetBeans `_hidden`). */
  readonly hidden?: readonly string[];
  /** Makes this entry a link (NetBeans shadow) to another entry path, e.g. `'Actions/Edit/delete'`. */
  readonly ref?: string;
  /** Plain data, readable without loading any code. */
  readonly attrs?: Readonly<Record<string, unknown>>;
  /** Lazy factory for the entry's instance. The `import()` lives here. */
  readonly instance?: () => unknown;
}

/** An entry added by the user (for example a customised toolbar button). Plain data only. */
export interface UserEntry {
  readonly id: string;
  readonly position?: number;
  readonly ref?: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
}

/** A merged, ordered, visible entry of a registry folder. */
export interface ResolvedEntry {
  readonly id: string;
  /** The folder path, e.g. `'Menu/File'`. */
  readonly folder: string;
  /** `folder/id`. */
  readonly path: string;
  readonly position: number | undefined;
  /** Attributes merged from every contributor, and from the ref target for links. */
  readonly attrs: Readonly<Record<string, unknown>>;
  /** For a link: the path of the entry it points to. */
  readonly ref: string | null;
  /** Module ids that contributed to this entry, in merge order. `'user'` marks the user overlay. */
  readonly contributors: readonly string[];
  /**
   * The module whose factory creates the instance (the link target's, for links), or `null` if the
   * entry has no instance. Modules that only override attributes or the position do not change it.
   */
  readonly instanceContributor: string | null;
  /** Whether {@link ResolvedEntry.instance} produces anything. */
  readonly hasInstance: boolean;
  /**
   * Creates (once) and returns the entry's instance, loading its code on first use.
   * Rejects if the entry has no instance.
   */
  instance(): Promise<unknown>;
  /** The instance if it has already been created, otherwise `undefined`. Never loads code. */
  loadedInstance(): unknown;
}

/** The contributor id used for user-overlay entries. */
export const USER_CONTRIBUTOR = 'user';

/** Joins and normalises registry path segments: `('Menu/', '/File')` gives `'Menu/File'`. */
export function registryPath(...segments: string[]): string {
  return segments
    .flatMap((s) => s.split('/'))
    .filter(Boolean)
    .join('/');
}

/**
 * Combines layers into one. Entries for the same folder are concatenated in order, so registry
 * merge rules (later entries with the same id win) apply as usual.
 */
export function mergeLayers(...layers: readonly LayerDefinition[]): LayerDefinition {
  const merged: Record<string, LayerEntry[]> = {};
  for (const layer of layers) {
    for (const [folder, entries] of Object.entries(layer)) {
      (merged[registryPath(folder)] ??= []).push(...entries);
    }
  }
  return merged;
}
