import { computed, Signal, signal } from '@angular/core';
import { Logger } from '../logging/log-service';
import { StorageService } from '../storage/storage-service';
import { registryPath, UserEntry } from './layer';

/** The user's customisations of one folder. */
export interface FolderOverlay {
  /** Ids hidden by the user. */
  readonly hidden?: readonly string[];
  /** An explicit order chosen by the user. Ids not listed follow, in their default order. */
  readonly order?: readonly string[];
  /** Entries the user added. */
  readonly added?: readonly UserEntry[];
  /** Attribute overrides per entry id, for example a changed key binding. */
  readonly attrs?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

/** Everything in the overlay, by folder path. */
export type OverlayData = Readonly<Record<string, FolderOverlay>>;

const NAMESPACE = 'meridian.registry';
const KEY = 'overlay';

/**
 * The writable layer above every module layer: the user's customisations (the NetBeans
 * `config/` directory). It is persisted through the {@link StorageService}. Removing a module
 * removes its entries, but the user's choices about them are kept for when it returns.
 */
export class UserOverlay {
  private readonly state = signal<OverlayData>({});
  private saving: Promise<void> = Promise.resolve();

  /** The overlay contents. */
  readonly data: Signal<OverlayData> = this.state.asReadonly();

  /** Whether the user has customised anything. */
  readonly isCustomized: Signal<boolean> = computed(() => Object.keys(this.state()).length > 0);

  constructor(
    private readonly storage: StorageService,
    private readonly logger: Logger,
  ) {}

  /** Loads the persisted overlay. Called once at startup. */
  async load(): Promise<void> {
    try {
      const stored = await this.storage.get(NAMESPACE, KEY);
      if (stored !== undefined && (typeof stored !== 'object' || stored === null)) {
        this.logger.warn('Ignoring a malformed registry overlay.');
        return;
      }
      if (stored) this.state.set(stored as OverlayData);
    } catch (error) {
      this.logger.error('Cannot load the registry overlay.', error);
    }
  }

  /** The overlay of `folder`. */
  folder(folder: string): FolderOverlay {
    return this.state()[registryPath(folder)] ?? {};
  }

  hide(folder: string, id: string): void {
    this.change(folder, (f) => ({ ...f, hidden: unique([...(f.hidden ?? []), id]) }));
  }

  show(folder: string, id: string): void {
    this.change(folder, (f) => ({ ...f, hidden: (f.hidden ?? []).filter((h) => h !== id) }));
  }

  /** Sets the user's order for `folder`. */
  setOrder(folder: string, ids: readonly string[]): void {
    this.change(folder, (f) => ({ ...f, order: unique(ids) }));
  }

  /** Adds an entry, replacing a user entry with the same id. */
  add(folder: string, entry: UserEntry): void {
    this.change(folder, (f) => ({
      ...f,
      added: [...(f.added ?? []).filter((e) => e.id !== entry.id), entry],
      hidden: (f.hidden ?? []).filter((h) => h !== entry.id),
    }));
  }

  /** Removes a user-added entry, or hides a module entry. */
  remove(folder: string, id: string): void {
    const added = this.folder(folder).added ?? [];
    if (added.some((e) => e.id === id)) {
      this.change(folder, (f) => ({ ...f, added: added.filter((e) => e.id !== id) }));
    } else {
      this.hide(folder, id);
    }
  }

  /** Overrides attributes of the entry `id`. A `undefined` value removes that override. */
  setAttributes(folder: string, id: string, attrs: Readonly<Record<string, unknown>>): void {
    this.change(folder, (f) => {
      const merged = Object.fromEntries(
        Object.entries({ ...f.attrs?.[id], ...attrs }).filter(([, v]) => v !== undefined),
      );
      return { ...f, attrs: { ...f.attrs, [id]: merged } };
    });
  }

  /** "Reset to defaults": drops the customisations of `folder` and its subfolders, or of everything. */
  reset(folder?: string): void {
    const prefix = folder === undefined ? null : registryPath(folder);
    this.state.update((data) =>
      prefix === null
        ? {}
        : Object.fromEntries(
            Object.entries(data).filter(
              ([path]) => path !== prefix && !path.startsWith(`${prefix}/`),
            ),
          ),
    );
    this.save();
  }

  /** Resolves when every change so far has been persisted. */
  flush(): Promise<void> {
    return this.saving;
  }

  private change(folder: string, update: (f: FolderOverlay) => FolderOverlay): void {
    const path = registryPath(folder);
    this.state.update((data) => {
      const next = compact(update(data[path] ?? {}));
      const rest = Object.fromEntries(Object.entries(data).filter(([p]) => p !== path));
      return next ? { ...rest, [path]: next } : rest;
    });
    this.save();
  }

  private save(): void {
    const data = this.state();
    this.saving = this.saving
      .then(() => this.storage.set(NAMESPACE, KEY, data))
      .catch((error: unknown) => {
        this.logger.error('Cannot save the registry overlay.', error);
      });
  }
}

function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Drops empty parts; returns `null` if nothing is left. */
function compact(f: FolderOverlay): FolderOverlay | null {
  const out: { -readonly [K in keyof FolderOverlay]: FolderOverlay[K] } = {};
  if (f.hidden?.length) out.hidden = f.hidden;
  if (f.order?.length) out.order = f.order;
  if (f.added?.length) out.added = f.added;
  const attrs = Object.entries(f.attrs ?? {}).filter(([, a]) => Object.keys(a).length > 0);
  if (attrs.length) out.attrs = Object.fromEntries(attrs);
  return Object.keys(out).length ? out : null;
}
