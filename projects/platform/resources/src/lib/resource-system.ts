import {
  computed,
  inject,
  Injectable,
  InjectionToken,
  Signal,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { StorageService } from '@meridian/core';
import { MimeRegistry } from './mime';
import {
  baseName,
  checkName,
  isWithin,
  joinPath,
  normalizePath,
  parentPath,
  ResourceEntry,
  ResourceEvent,
  ResourceProvider,
  StorageResourceProvider,
} from './resource-provider';

/**
 * The application's {@link ResourceProvider}. By default the files are kept through the
 * platform's `StorageService` (IndexedDB in applications). Provide another one to change it:
 * `{ provide: RESOURCE_PROVIDER, useValue: new MemoryResourceProvider({ '/a.txt': 'A' }) }`.
 */
export const RESOURCE_PROVIDER = new InjectionToken<ResourceProvider>('RESOURCE_PROVIDER', {
  providedIn: 'root',
  factory: () => new StorageResourceProvider(inject(StorageService)),
});

/**
 * A live handle on a file or folder: the `FileObject` equivalent. The system keeps one handle per
 * path, so handles can be compared with `===`. Its signals follow changes, renames and moves;
 * {@link valid} turns `false` once it is deleted.
 */
export class ResourceObject {
  private readonly entry: WritableSignal<ResourceEntry>;
  private readonly isValid = signal(true);
  private readonly contentChanges = signal(0);
  private readonly childChanges = signal(0);

  readonly isFolder: boolean;
  readonly path: Signal<string>;
  /** The name with its extension. */
  readonly name: Signal<string>;
  /** The extension without the dot, lower case, or `''`. */
  readonly extension: Signal<string>;
  readonly size: Signal<number>;
  readonly modified: Signal<number>;
  readonly attributes: Signal<Readonly<Record<string, unknown>>>;
  /** `'folder'` for folders; otherwise resolved from the name by the `MIMEResolvers` folder. */
  readonly mimeType: Signal<string>;
  /** Whether the resource still exists. */
  readonly valid: Signal<boolean> = this.isValid.asReadonly();
  /** Increments when the file's content changes. */
  readonly contentVersion: Signal<number> = this.contentChanges.asReadonly();
  /** Increments when a folder's direct children change. */
  readonly childrenVersion: Signal<number> = this.childChanges.asReadonly();

  constructor(
    private readonly system: ResourceSystem,
    entry: ResourceEntry,
  ) {
    this.entry = signal(entry);
    this.isFolder = entry.isFolder;
    this.path = computed(() => this.entry().path);
    this.name = computed(() => baseName(this.path()));
    this.extension = computed(() => {
      const name = this.name();
      const dot = name.lastIndexOf('.');
      return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    });
    this.size = computed(() => this.entry().size);
    this.modified = computed(() => this.entry().modified);
    this.attributes = computed(() => this.entry().attributes);
    this.mimeType = computed(() => system.mime.resolve(this.name(), this.isFolder));
  }

  /** The containing folder, or `null` for the root. */
  async parent(): Promise<ResourceObject | null> {
    const parent = parentPath(untracked(this.path));
    return parent === null ? null : this.system.find(parent);
  }

  /** A folder's direct children, folders first, then by name. */
  async children(): Promise<readonly ResourceObject[]> {
    const entries = await this.system.provider.list(untracked(this.path));
    return entries
      .map((e) => this.system.handle(e))
      .sort((a, b) => Number(b.isFolder) - Number(a.isFolder));
  }

  /** The file's text. */
  read(): Promise<string> {
    return this.system.provider.read(untracked(this.path));
  }

  /** Replaces the file's text. */
  async write(content: string): Promise<void> {
    this.system.update(await this.system.provider.write(untracked(this.path), content));
  }

  /** Renames the resource within its folder. */
  async rename(name: string): Promise<void> {
    checkName(name);
    const parent = parentPath(untracked(this.path)) ?? '/';
    await this.system.provider.move(untracked(this.path), joinPath(parent, name));
  }

  /** Moves the resource into `folder`. */
  async moveTo(folder: ResourceObject): Promise<void> {
    await this.system.provider.move(
      untracked(this.path),
      joinPath(untracked(folder.path), untracked(this.name)),
    );
  }

  /** Deletes the resource (a folder with all its contents). */
  delete(): Promise<void> {
    return this.system.provider.delete(untracked(this.path));
  }

  /** Sets one attribute; `undefined` removes it. */
  async setAttribute(name: string, value: unknown): Promise<void> {
    this.system.update(
      await this.system.provider.setAttributes(untracked(this.path), { [name]: value }),
    );
  }

  /** Creates a file in this folder. */
  async createFile(name: string, content = ''): Promise<ResourceObject> {
    const path = joinPath(untracked(this.path), name);
    if (await this.system.provider.stat(path)) throw new Error(`"${name}" already exists.`);
    return this.system.handle(await this.system.provider.write(path, content));
  }

  /** Creates a folder in this folder. */
  async createFolder(name: string): Promise<ResourceObject> {
    return this.system.handle(
      await this.system.provider.createFolder(joinPath(untracked(this.path), name)),
    );
  }

  /** @internal Used by the system as the provider reports changes. */
  setEntry(entry: ResourceEntry): void {
    this.entry.set(entry);
  }

  /** @internal Gives the handle a new path after a move. */
  setPath(path: string): void {
    this.entry.update((entry) => ({ ...entry, path }));
  }

  /** @internal */
  invalidate(): void {
    this.isValid.set(false);
  }

  /** @internal */
  touchContent(): void {
    this.contentChanges.update((n) => n + 1);
  }

  /** @internal */
  touchChildren(): void {
    this.childChanges.update((n) => n + 1);
  }
}

/**
 * The application's files: one live {@link ResourceObject} per path over the
 * {@link RESOURCE_PROVIDER}.
 */
@Injectable({ providedIn: 'root' })
export class ResourceSystem {
  readonly provider = inject(RESOURCE_PROVIDER);
  readonly mime = inject(MimeRegistry);
  private readonly handles = new Map<string, ResourceObject>();
  private readonly listeners = new Set<(event: ResourceEvent) => void>();

  constructor() {
    this.provider.watch((event) => {
      untracked(() => {
        void this.apply(event);
      });
    });
  }

  /** The root folder. */
  async root(): Promise<ResourceObject> {
    const root = await this.find('/');
    if (!root) throw new Error('The resource provider has no root folder.');
    return root;
  }

  /** The resource at `path`, or `null` if there is none. */
  async find(path: string): Promise<ResourceObject | null> {
    const normal = normalizePath(path);
    const cached = this.handles.get(normal);
    if (cached) return cached;
    const entry = await this.provider.stat(normal);
    return entry ? this.handle(entry) : null;
  }

  /** Calls `listener` after each change, once the handles are up to date. */
  onChange(listener: (event: ResourceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** @internal The handle of `entry`, created if needed and updated. */
  handle(entry: ResourceEntry): ResourceObject {
    const existing = this.handles.get(entry.path);
    if (existing) {
      existing.setEntry(entry);
      return existing;
    }
    const created = new ResourceObject(this, entry);
    this.handles.set(entry.path, created);
    return created;
  }

  /** @internal Updates the cached handle of `entry`, if any. */
  update(entry: ResourceEntry): void {
    this.handles.get(entry.path)?.setEntry(entry);
  }

  private touchFolder(path: string): void {
    const parent = parentPath(path);
    if (parent !== null) this.handles.get(parent)?.touchChildren();
  }

  private async apply(event: ResourceEvent): Promise<void> {
    if (event.type === 'changed' || event.type === 'attributes') {
      const handle = this.handles.get(event.path);
      if (handle) {
        if (event.type === 'changed') handle.touchContent();
        const entry = await this.provider.stat(event.path);
        if (entry) handle.setEntry(entry);
      }
    }
    switch (event.type) {
      case 'created':
        this.touchFolder(event.path);
        break;
      case 'deleted':
        for (const [path, handle] of [...this.handles]) {
          if (!isWithin(path, event.path)) continue;
          handle.invalidate();
          this.handles.delete(path);
        }
        this.touchFolder(event.path);
        break;
      case 'moved': {
        const from = event.oldPath ?? event.path;
        const moved = [...this.handles].filter(([path]) => isWithin(path, from));
        for (const [path] of moved) this.handles.delete(path);
        for (const [path, handle] of moved) {
          const next = event.path + path.slice(from.length);
          handle.setPath(next);
          this.handles.set(next, handle);
        }
        this.touchFolder(from);
        this.touchFolder(event.path);
        break;
      }
    }
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Listeners must not break each other.
      }
    }
  }
}
