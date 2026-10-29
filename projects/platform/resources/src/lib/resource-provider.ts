import { StorageService } from '@meridian/core';

/** What a provider knows about one file or folder. */
export interface ResourceEntry {
  /** Absolute and normalised: `'/'`, `'/notes'`, `'/notes/todo.txt'`. */
  readonly path: string;
  readonly isFolder: boolean;
  /** Content length in characters (0 for folders). */
  readonly size: number;
  /** Last modification, in milliseconds since the epoch. */
  readonly modified: number;
  readonly attributes: Readonly<Record<string, unknown>>;
}

/** A change in a provider. */
export interface ResourceEvent {
  readonly type: 'created' | 'changed' | 'deleted' | 'moved' | 'attributes';
  readonly path: string;
  /** For `moved`: where the resource was. */
  readonly oldPath?: string;
}

/**
 * A virtual file system: the NetBeans `FileSystem` equivalent. Files hold text. Every method is
 * async, so a provider can sit on IndexedDB or on a server.
 *
 * A REST-backed provider maps the methods to requests, for example `GET /files?folder=` for
 * {@link list}, `GET`/`PUT`/`DELETE /files/<path>` for {@link read}, {@link write} and
 * {@link delete}, and `POST /files/<path>:move` for {@link move}, and calls the
 * {@link watch} listeners after its own changes (and for server-sent events, if it has them).
 */
export interface ResourceProvider {
  stat(path: string): Promise<ResourceEntry | null>;
  /** The direct children of a folder, sorted by name. */
  list(folder: string): Promise<readonly ResourceEntry[]>;
  read(path: string): Promise<string>;
  /** Writes a file, creating it if needed. Its folder must exist. */
  write(path: string, content: string): Promise<ResourceEntry>;
  createFolder(path: string): Promise<ResourceEntry>;
  /** Deletes a file, or a folder with everything in it. */
  delete(path: string): Promise<void>;
  /** Moves or renames a file or folder (with its contents). */
  move(from: string, to: string): Promise<ResourceEntry>;
  /** Merges attributes; `undefined` values remove them. */
  setAttributes(
    path: string,
    attributes: Readonly<Record<string, unknown>>,
  ): Promise<ResourceEntry>;
  /** Calls `listener` after every change. Returns a function that stops it. */
  watch(listener: (event: ResourceEvent) => void): () => void;
}

/** Normalises a path: leading `/`, no trailing `/`, no empty, `.` or `..` segments. */
export function normalizePath(path: string): string {
  const segments: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return `/${segments.join('/')}`;
}

/** The folder containing `path`, or `null` for the root. */
export function parentPath(path: string): string | null {
  const normal = normalizePath(path);
  if (normal === '/') return null;
  return normalizePath(normal.slice(0, normal.lastIndexOf('/')));
}

/** The last segment of `path` (`''` for the root). */
export function baseName(path: string): string {
  const normal = normalizePath(path);
  return normal.slice(normal.lastIndexOf('/') + 1);
}

/** Joins a folder and a name. */
export function joinPath(folder: string, name: string): string {
  return normalizePath(`${folder}/${name}`);
}

/** Whether `path` is `ancestor` or inside it. */
export function isWithin(path: string, ancestor: string): boolean {
  return ancestor === '/' || path === ancestor || path.startsWith(`${ancestor}/`);
}

const INVALID_NAME = /[/\\]|^\.\.?$/;

/** Throws if `name` cannot be a file or folder name. */
export function checkName(name: string): void {
  if (!name.trim() || INVALID_NAME.test(name)) throw new Error(`"${name}" is not a valid name.`);
}

interface Stored {
  isFolder: boolean;
  content: string;
  modified: number;
  attributes: Readonly<Record<string, unknown>>;
}

/**
 * A provider that keeps everything in memory. Subclasses persist the changes
 * ({@link StorageResourceProvider}).
 */
export class MemoryResourceProvider implements ResourceProvider {
  protected readonly entries = new Map<string, Stored>([
    ['/', { isFolder: true, content: '', modified: Date.now(), attributes: {} }],
  ]);
  private readonly listeners = new Set<(event: ResourceEvent) => void>();

  /** Optionally seeded with files: `{ '/notes/todo.txt': 'Buy milk' }` (folders are created). */
  constructor(files: Readonly<Record<string, string>> = {}) {
    for (const [path, content] of Object.entries(files)) this.seed(normalizePath(path), content);
  }

  async stat(path: string): Promise<ResourceEntry | null> {
    await this.ready();
    const normal = normalizePath(path);
    const stored = this.entries.get(normal);
    return stored ? toEntry(normal, stored) : null;
  }

  async list(folder: string): Promise<readonly ResourceEntry[]> {
    await this.ready();
    const normal = normalizePath(folder);
    this.folder(normal);
    return [...this.entries]
      .filter(([path]) => path !== '/' && parentPath(path) === normal)
      .map(([path, stored]) => toEntry(path, stored))
      .sort((a, b) => baseName(a.path).localeCompare(baseName(b.path)));
  }

  async read(path: string): Promise<string> {
    await this.ready();
    const stored = this.file(normalizePath(path));
    return stored.content;
  }

  async write(path: string, content: string): Promise<ResourceEntry> {
    await this.ready();
    const normal = normalizePath(path);
    const existing = this.entries.get(normal);
    if (existing?.isFolder) throw new Error(`${normal} is a folder.`);
    this.folder(parentPath(normal) ?? '/');
    checkName(baseName(normal));
    const stored: Stored = {
      isFolder: false,
      content,
      modified: Date.now(),
      attributes: existing?.attributes ?? {},
    };
    this.entries.set(normal, stored);
    await this.persist([normal], []);
    this.emit({ type: existing ? 'changed' : 'created', path: normal });
    return toEntry(normal, stored);
  }

  async createFolder(path: string): Promise<ResourceEntry> {
    await this.ready();
    const normal = normalizePath(path);
    if (this.entries.has(normal)) throw new Error(`${normal} already exists.`);
    this.folder(parentPath(normal) ?? '/');
    checkName(baseName(normal));
    const stored: Stored = { isFolder: true, content: '', modified: Date.now(), attributes: {} };
    this.entries.set(normal, stored);
    await this.persist([normal], []);
    this.emit({ type: 'created', path: normal });
    return toEntry(normal, stored);
  }

  async delete(path: string): Promise<void> {
    await this.ready();
    const normal = normalizePath(path);
    if (normal === '/') throw new Error('The root folder cannot be deleted.');
    if (!this.entries.has(normal)) throw new Error(`${normal} does not exist.`);
    const removed = [...this.entries.keys()].filter((p) => isWithin(p, normal));
    for (const p of removed) this.entries.delete(p);
    await this.persist([], removed);
    this.emit({ type: 'deleted', path: normal });
  }

  async move(from: string, to: string): Promise<ResourceEntry> {
    await this.ready();
    const source = normalizePath(from);
    const target = normalizePath(to);
    if (source === '/') throw new Error('The root folder cannot be moved.');
    if (!this.entries.has(source)) throw new Error(`${source} does not exist.`);
    if (this.entries.has(target)) throw new Error(`${target} already exists.`);
    if (isWithin(target, source)) throw new Error('A folder cannot be moved into itself.');
    this.folder(parentPath(target) ?? '/');
    checkName(baseName(target));
    const moved = [...this.entries].filter(([p]) => isWithin(p, source));
    for (const [p] of moved) this.entries.delete(p);
    const added: string[] = [];
    for (const [p, stored] of moved) {
      const next = target + p.slice(source.length);
      this.entries.set(next, stored);
      added.push(next);
    }
    await this.persist(
      added,
      moved.map(([p]) => p),
    );
    this.emit({ type: 'moved', path: target, oldPath: source });
    const [, root] = moved.find(([p]) => p === source) ?? [];
    if (!root) throw new Error(`${source} does not exist.`);
    return toEntry(target, root);
  }

  async setAttributes(
    path: string,
    attributes: Readonly<Record<string, unknown>>,
  ): Promise<ResourceEntry> {
    await this.ready();
    const normal = normalizePath(path);
    const stored = this.entries.get(normal);
    if (!stored) throw new Error(`${normal} does not exist.`);
    const merged = Object.fromEntries(
      Object.entries({ ...stored.attributes, ...attributes }).filter(([, v]) => v !== undefined),
    );
    const next = { ...stored, attributes: merged };
    this.entries.set(normal, next);
    await this.persist([normal], []);
    this.emit({ type: 'attributes', path: normal });
    return toEntry(normal, next);
  }

  watch(listener: (event: ResourceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Resolves once the provider's content is available. */
  protected ready(): Promise<void> {
    return Promise.resolve();
  }

  /** Saves changed paths and forgets removed ones, through {@link persistence} if set. */
  protected async persist(changed: readonly string[], removed: readonly string[]): Promise<void> {
    await this.persistence?.(changed, removed);
  }

  /** How subclasses persist changes. The memory provider keeps nothing. */
  protected persistence:
    ((changed: readonly string[], removed: readonly string[]) => Promise<void>) | undefined;

  /** Adds a file and its folders without events, for seeding. */
  protected seed(path: string, content: string): void {
    for (let folder = parentPath(path); folder && !this.entries.has(folder);) {
      this.entries.set(folder, {
        isFolder: true,
        content: '',
        modified: Date.now(),
        attributes: {},
      });
      folder = parentPath(folder);
    }
    this.entries.set(path, { isFolder: false, content, modified: Date.now(), attributes: {} });
  }

  protected emit(event: ResourceEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A failing listener must not break the change that was made.
      }
    }
  }

  private folder(path: string): Stored {
    const stored = this.entries.get(path);
    if (!stored?.isFolder) throw new Error(`${path} is not a folder.`);
    return stored;
  }

  private file(path: string): Stored {
    const stored = this.entries.get(path);
    if (!stored || stored.isFolder) throw new Error(`${path} is not a file.`);
    return stored;
  }
}

function toEntry(path: string, stored: Stored): ResourceEntry {
  return {
    path,
    isFolder: stored.isFolder,
    size: stored.content.length,
    modified: stored.modified,
    attributes: stored.attributes,
  };
}

const NAMESPACE = 'meridian.resources';

function isStored(value: unknown): value is Stored {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<Stored>;
  return (
    typeof v.isFolder === 'boolean' &&
    typeof v.content === 'string' &&
    typeof v.modified === 'number' &&
    typeof v.attributes === 'object'
  );
}

/**
 * A provider persisted through the platform's `StorageService`, which is IndexedDB in
 * applications (`indexedDbStorage`) and memory in tests. Everything loads on first use; each
 * change is written through.
 */
export class StorageResourceProvider extends MemoryResourceProvider {
  private loading: Promise<void> | null = null;

  constructor(
    private readonly storage: StorageService,
    private readonly namespace = NAMESPACE,
    /** Files to create when the storage is empty, as for {@link MemoryResourceProvider}. */
    private readonly initialFiles: Readonly<Record<string, string>> = {},
  ) {
    super();
    this.persistence = (changed, removed) => this.save(changed, removed);
  }

  protected override ready(): Promise<void> {
    this.loading ??= this.load();
    return this.loading;
  }

  private async save(changed: readonly string[], removed: readonly string[]): Promise<void> {
    for (const path of removed) {
      if (!changed.includes(path)) await this.storage.delete(this.namespace, path);
    }
    for (const path of changed) {
      await this.storage.set(this.namespace, path, this.entries.get(path));
    }
  }

  private async load(): Promise<void> {
    const keys = await this.storage.keys(this.namespace);
    if (keys.length === 0) {
      for (const [path, content] of Object.entries(this.initialFiles)) {
        this.seed(normalizePath(path), content);
      }
      await this.save([...this.entries.keys()], []);
      return;
    }
    for (const key of keys) {
      const value = await this.storage.get(this.namespace, key);
      if (isStored(value)) this.entries.set(normalizePath(key), value);
    }
  }
}
