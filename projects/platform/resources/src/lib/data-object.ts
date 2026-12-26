import {
  computed,
  effect,
  EffectRef,
  EnvironmentInjector,
  inject,
  Injectable,
  linkedSignal,
  runInInjectionContext,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import { CallbackKeys } from '@meridian/actions';
import {
  AbstractLookup,
  ContributionRegistry,
  I18nService,
  InstanceContent,
  LayerDefinition,
  Lookup,
  LookupProvider,
  ModuleManager,
  msg,
  registryPath,
} from '@meridian/core';
import {
  ChildFactory,
  Children,
  Node,
  NodeTransfer,
  property,
  propertySet,
  Subscribable,
} from '@meridian/nodes';
import { WindowManager } from '@meridian/windows';
import { Closable, Editable, Openable, Renameable, Savable } from './capabilities';
import { MimeRegistry, mimeChain } from './mime';
import { parentPath } from './resource-provider';
import { ResourceObject, ResourceSystem } from './resource-system';
import { SavableRegistry } from './savable-registry';

/** The view that shows DataObjects: one MultiView editor per file, keyed by its path. */
export const DOCUMENT_VIEW_ID = 'meridian.document';

/** The id of the Open action that node delegates offer. */
export const OPEN_ACTION_ID = 'meridian.resources.open';

/**
 * Turns a resource into a DataObject, or returns `null` to let the next factory try. It runs in
 * the contributing module's injection context.
 */
export type DataObjectFactory = (
  resource: ResourceObject,
) => DataObject | null | Promise<DataObject | null>;

/** The registry folder of the DataObject factories for `mimeType`. */
export function loaderFolder(mimeType: string, kind: 'Factories' | 'Actions'): string {
  return registryPath('Loaders', mimeType, kind);
}

/**
 * Registers a DataObject factory for a MIME type in `Loaders/<mime>/Factories`. The most
 * specific type of a file's MIME chain is tried first.
 *
 * @example
 * layer: registerDataObjectFactory('text/x-customer+json', () =>
 *   import('./customer-data-object').then((m) => (r) => new CustomerDataObject(r)))
 */
export function registerDataObjectFactory(
  mimeType: string,
  factory: () => DataObjectFactory | Promise<DataObjectFactory>,
  options: { readonly id?: string; readonly position?: number } = {},
): LayerDefinition {
  return {
    [loaderFolder(mimeType, 'Factories')]: [
      {
        id: options.id ?? 'factory',
        ...(options.position !== undefined ? { position: options.position } : {}),
        instance: factory,
      },
    ],
  };
}

/**
 * A resource's in-memory model: the `DataObject` equivalent. Its lookup carries its
 * capabilities: `Openable`, `Editable`, `Closable`, `Renameable`, the node delegate and, while
 * it is modified, `Savable`.
 *
 * The text loads on {@link load}. {@link setText} marks it modified; {@link save} writes it.
 * Every editor element of the same file shares one DataObject. Subclasses add capabilities to
 * {@link content}.
 *
 * Create DataObjects in an injection context, as factories run.
 */
export class DataObject implements LookupProvider {
  protected readonly windows = inject(WindowManager, { optional: true });
  protected readonly savables = inject(SavableRegistry);
  protected readonly system = inject(ResourceSystem);
  protected readonly injector = inject(EnvironmentInjector);
  private readonly editors = inject(DocumentEditors);
  private readonly mime = inject(MimeRegistry);
  /** The lookup's content. */
  readonly content = new InstanceContent();
  readonly lookup: Lookup = new AbstractLookup(this.content);
  private readonly loaded = signal<string | null>(null);
  private readonly dirty = signal(false);
  /** The text as last loaded or saved: getting back to it, for example by undoing, is clean. */
  private savedText: string | null = null;
  private loading: Promise<string> | null = null;
  private editor: string | null = null;
  /** Keeps the editor's tab in step with the file. */
  private tab: EffectRef | null = null;

  /** The file's name. */
  readonly displayName: Signal<string>;
  /** The text, once loaded; changes with {@link setText}. */
  readonly text: Signal<string | null> = this.loaded.asReadonly();
  /** Whether there are unsaved changes. */
  readonly modified: Signal<boolean> = this.dirty.asReadonly();
  readonly nodeDelegate: Node;

  /** Registered with the {@link SavableRegistry} while modified. */
  readonly savable: Savable;

  /**
   * The element that the editor should show next. The editor takes the request and clears it.
   * @internal
   */
  readonly elementRequest = signal<string | null>(null);

  constructor(readonly resource: ResourceObject) {
    this.displayName = computed(() => this.label());
    this.savable = {
      displayName: this.displayName,
      save: () => this.save(),
      discard: () => this.revert(),
    };
    this.content.add(this);
    const openable: Openable = { open: () => this.open() };
    this.content.add(openable, Openable);
    if (!resource.isFolder) {
      const editable: Editable = { edit: () => this.open() };
      this.content.add(editable, Editable);
      const closable: Closable = { close: () => this.close() };
      this.content.add(closable, Closable);
    }
    const renameable: Renameable = { rename: (name) => this.rename(name) };
    this.content.add(renameable, Renameable);
    this.nodeDelegate = this.createNodeDelegate();
    this.content.add(this.nodeDelegate);
    const stop = this.system.onChange((event) => {
      if (event.path !== untracked(resource.path)) return;
      if (event.type === 'deleted') {
        stop();
        this.markClean();
        void this.closeEditor(true);
      } else if (event.type === 'changed' && !untracked(this.dirty) && this.loading) {
        // Changed elsewhere and not edited here: follow it.
        void this.reload();
      }
    });
  }

  /** Loads the text once and returns it. */
  load(): Promise<string> {
    this.loading ??= this.resource.read().then((text) => {
      if (untracked(this.loaded) === null) {
        this.loaded.set(text);
        this.savedText = text;
      }
      return untracked(this.loaded) ?? text;
    });
    return this.loading;
  }

  /**
   * Replaces the text and marks the DataObject modified, or unmodified when the text is back to
   * what was last saved (after Undo, for example).
   */
  setText(text: string): void {
    untracked(() => {
      if (this.loaded() === text) return;
      this.loaded.set(text);
      if (text === this.savedText) {
        this.markClean();
      } else if (!this.dirty()) {
        this.dirty.set(true);
        this.content.add(this.savable, Savable);
        this.savables.register(this.savable);
      }
    });
  }

  /** Writes the text and clears the modified state. */
  async save(): Promise<void> {
    const text = untracked(this.loaded);
    if (!untracked(this.dirty) || text === null) return;
    await this.resource.write(text);
    this.savedText = text;
    // Edits made while writing stay unsaved.
    if (untracked(this.loaded) === text) this.markClean();
  }

  /** Throws the unsaved changes away and reloads the text. */
  async revert(): Promise<void> {
    this.markClean();
    if (this.loading) await this.reload();
  }

  /**
   * Opens the file in its MultiView editor, or activates the editor if it is open. `element` is
   * the id of the element to show; without it, an open editor stays as it is.
   */
  async open(options: { readonly element?: string } = {}): Promise<void> {
    if (!this.windows) return;
    if (options.element !== undefined) this.elementRequest.set(options.element);
    await this.editors.ready();
    if (this.editor && this.windows.isOpen(this.editor)) {
      this.windows.activate(this.editor, true);
      return;
    }
    this.editor = await this.windows.open(DOCUMENT_VIEW_ID, {
      key: this.editorKey(),
      input: this,
    });
  }

  /**
   * Remembers the editor showing this DataObject and keeps its tab's title, tooltip, icon and
   * modified marker in step with the file. The MultiView editor calls it, and so does the
   * restore of a layout for editors not shown yet. An editor not shown yet is created when the
   * file moves, so that the layout saves the new path.
   */
  attachEditor(instanceId: string): void {
    this.editor = instanceId;
    this.editors.owners.set(instanceId, this);
    this.tab?.destroy();
    const windows = this.windows;
    const context = windows?.contextOf(instanceId);
    if (!windows || !context) return;
    const path = untracked(this.resource.path);
    this.tab = effect(
      () => {
        if (!windows.isOpen(instanceId)) return;
        context.displayName.set(this.displayName());
        context.tooltip.set(this.resource.path());
        context.icon.set(this.mime.iconOf(this.resource.mimeType()));
        context.dirty.set(this.modified());
        if (this.resource.path() !== path) {
          untracked(() => {
            void windows.componentFor(instanceId);
          });
        }
      },
      { injector: this.injector },
    );
  }

  /** Closes the editor, asking to save first. Resolves with whether it is closed. */
  async close(): Promise<boolean> {
    return this.closeEditor(false);
  }

  async rename(name: string): Promise<void> {
    await this.resource.rename(name);
  }

  /** Deletes the file (or folder) and closes its editor without asking. */
  async delete(): Promise<void> {
    this.markClean();
    await this.closeEditor(true);
    await this.resource.delete();
  }

  /**
   * The key of a new editor: the path, unless an editor opened under that path is still open for
   * a file that was renamed or moved away from it since.
   */
  private editorKey(): string {
    const path = untracked(this.resource.path);
    const windows = this.windows;
    if (!windows) return path;
    for (let n = 1; ; n++) {
      const key = n === 1 ? path : `${path}#${String(n)}`;
      const instanceId = `${DOCUMENT_VIEW_ID}:${key}`;
      const owner = this.editors.owners.get(instanceId);
      // An editor not created yet (a background tab after a reload) is taken to be this file's.
      if (!owner || owner === this || !windows.isOpen(instanceId)) return key;
    }
  }

  /** The name shown for the DataObject: the file name. Override for another name; read signals. */
  protected label(): string {
    return this.resource.name();
  }

  /** The node shown for this DataObject in explorer views. Override for another node. */
  protected createNodeDelegate(): Node {
    return runInInjectionContext(this.injector, () => new DataNode(this));
  }

  private markClean(): void {
    untracked(() => {
      if (!this.dirty()) return;
      this.dirty.set(false);
      this.content.remove(this.savable);
      this.savables.unregister(this.savable);
    });
  }

  private async reload(): Promise<void> {
    const text = await this.resource.read();
    this.savedText = text;
    this.loaded.set(text);
  }

  private async closeEditor(force: boolean): Promise<boolean> {
    if (!this.windows || !this.editor || !this.windows.isOpen(this.editor)) return true;
    return this.windows.close(this.editor, { force });
  }
}

/** Finds the DataObject of each resource: the `DataObject.find` equivalent. */
@Injectable({ providedIn: 'root' })
export class DataObjects {
  private readonly registry = inject(ContributionRegistry);
  private readonly modules = inject(ModuleManager);
  private readonly system = inject(ResourceSystem);
  private readonly injector = inject(EnvironmentInjector);
  private readonly cache = new WeakMap<ResourceObject, Promise<DataObject>>();
  private readonly created = new WeakMap<ResourceObject, DataObject>();

  /** The DataObject of `resource`, created on first request and then reused. */
  find(resource: ResourceObject): Promise<DataObject> {
    let found = this.cache.get(resource);
    if (!found) {
      found = this.create(resource).then((data) => {
        this.created.set(resource, data);
        return data;
      });
      found.catch(() => this.cache.delete(resource));
      this.cache.set(resource, found);
    }
    return found;
  }

  /** The DataObject of the resource at `path`, or `null` if there is no such resource. */
  async findPath(path: string): Promise<DataObject | null> {
    const resource = await this.system.find(path);
    return resource ? this.find(resource) : null;
  }

  /** The DataObject of `resource` if it was already created. */
  existing(resource: ResourceObject): DataObject | null {
    return this.created.get(resource) ?? null;
  }

  private async create(resource: ResourceObject): Promise<DataObject> {
    const mimeType = untracked(resource.mimeType);
    for (const type of mimeChain(mimeType)) {
      for (const entry of untracked(
        this.registry.folder(loaderFolder(type, 'Factories')).entries,
      )) {
        const factory = (await entry.instance()) as DataObjectFactory;
        const data = await runInInjectionContext(this.modules.injectorFor(entry), () =>
          factory(resource),
        );
        if (data) return data;
      }
    }
    return runInInjectionContext(this.injector, () => new DataObject(resource));
  }
}

/**
 * @internal Which DataObject each document editor shows, by view instance id. Editors restored
 * with the layout have no component until they are first shown; it binds them to their files
 * (the path they saved, or their key) as they appear, so that opening the file shows its editor
 * and the tab follows renames.
 */
@Injectable({ providedIn: 'root' })
export class DocumentEditors {
  readonly owners = new Map<string, DataObject>();
  private readonly windows = inject(WindowManager, { optional: true });
  private readonly injector = inject(EnvironmentInjector);
  private readonly seen = new Set<string>();
  private binding: Promise<void> = Promise.resolve();

  constructor() {
    const windows = this.windows;
    if (!windows) return;
    effect(() => {
      windows.instances();
      untracked(() => {
        this.bindNew();
      });
    });
  }

  /** Resolves when the editors open so far are bound to their files. */
  ready(): Promise<void> {
    this.bindNew();
    return this.binding;
  }

  private bindNew(): void {
    const windows = this.windows;
    if (!windows) return;
    const fresh = untracked(windows.instances)
      .map((instance) => instance.instanceId)
      .filter((id) => id.startsWith(`${DOCUMENT_VIEW_ID}:`) && !this.seen.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) this.seen.add(id);
    this.binding = this.binding.then(() => this.bind(windows, fresh));
  }

  private async bind(windows: WindowManager, instanceIds: readonly string[]): Promise<void> {
    const dataObjects = this.injector.get(DataObjects);
    for (const instanceId of instanceIds) {
      const context = windows.contextOf(instanceId);
      if (!context || this.owners.has(instanceId)) continue;
      const state = windows.savedState(instanceId) as { path?: unknown } | undefined;
      const path = typeof state?.path === 'string' ? state.path : context.key;
      if (!path) continue;
      const data = await dataObjects.findPath(path).catch(() => null);
      if (data && !this.owners.has(instanceId) && untracked(() => windows.isOpen(instanceId))) {
        data.attachEditor(instanceId);
      }
    }
  }
}

/** The children of a folder's node: its resources' node delegates, live. */
class FolderChildren extends ChildFactory<DataObject> {
  constructor(
    private readonly folder: ResourceObject,
    private readonly system: ResourceSystem,
    private readonly dataObjects: DataObjects,
  ) {
    super();
  }

  createKeys(): Subscribable<readonly DataObject[]> {
    return {
      subscribe: (observer) => {
        let closed = false;
        const load = () => {
          this.folder
            .children()
            .then((resources) => Promise.all(resources.map((r) => this.dataObjects.find(r))))
            .then(
              (data) => {
                if (!closed) observer.next(data);
              },
              (error: unknown) => {
                if (!closed) observer.error(error);
              },
            );
        };
        load();
        const stop = this.system.onChange((event) => {
          const folder = untracked(this.folder.path);
          const parents = [
            parentPath(event.path),
            event.oldPath ? parentPath(event.oldPath) : null,
          ];
          if (parents.includes(folder)) load();
        });
        return {
          unsubscribe: () => {
            closed = true;
            stop();
          },
        };
      },
    };
  }

  createNode(data: DataObject): Node {
    return data.nodeDelegate;
  }
}

/**
 * The node delegate of a DataObject: the `DataNode` equivalent. It follows the resource's name,
 * shows its type's icon, lists a folder's contents, and offers Open, Cut, Copy, Paste, Delete,
 * Rename and the `Loaders/<mime>/Actions` folder. Folders accept files moved or copied into
 * them. Its properties show the resource's details.
 *
 * Create it in an injection context.
 */
export class DataNode extends Node {
  constructor(readonly dataObject: DataObject) {
    const resource = dataObject.resource;
    const mime = inject(MimeRegistry);
    const system = inject(ResourceSystem);
    const dataObjects = inject(DataObjects);
    const name = linkedSignal(() => resource.name());
    const rootName = inject(I18nService).format(msg('meridian.resources.files'));
    const paste = `meridian.${CallbackKeys.paste}`;
    super({
      name,
      displayName: linkedSignal(() => (resource.path() === '/' ? rootName : resource.name())),
      shortDescription: linkedSignal(() => resource.path()),
      icon: linkedSignal<string | null>(() => mime.iconOf(resource.mimeType())),
      lookup: dataObject.lookup,
      children: resource.isFolder
        ? Children.create(new FolderChildren(resource, system, dataObjects), { async: true })
        : Children.LEAF,
      actions: () => [
        ...(resource.isFolder ? [paste] : [OPEN_ACTION_ID]),
        null,
        `meridian.${CallbackKeys.cut}`,
        `meridian.${CallbackKeys.copy}`,
        null,
        `meridian.${CallbackKeys.delete}`,
        `meridian.${CallbackKeys.rename}`,
        null,
        { folder: loaderFolder(untracked(resource.mimeType), 'Actions') },
      ],
      preferredAction: resource.isFolder ? null : OPEN_ACTION_ID,
      propertySets: [
        propertySet('meridian.resources.file', 'File', [
          property({
            id: 'name',
            displayName: 'Name',
            value: resource.name,
            set: (value: string) => dataObject.rename(value),
          }),
          property({ id: 'path', displayName: 'Path', value: resource.path }),
          property({ id: 'mimeType', displayName: 'Type', value: resource.mimeType }),
          ...(resource.isFolder
            ? []
            : [
                property({ id: 'size', displayName: 'Size', type: 'number', value: resource.size }),
                property({
                  id: 'modified',
                  displayName: 'Modified',
                  value: () => new Date(resource.modified()).toLocaleString(),
                }),
              ]),
        ]),
      ],
    });
  }

  override canRename(): boolean {
    return untracked(this.dataObject.resource.path) !== '/';
  }

  override async setName(name: string): Promise<void> {
    await this.dataObject.rename(name);
  }

  override canDestroy(): boolean {
    return this.canRename();
  }

  override async destroy(): Promise<void> {
    await this.dataObject.delete();
    await super.destroy();
  }

  override canCopy(): boolean {
    return !this.dataObject.resource.isFolder;
  }

  override canCut(): boolean {
    return this.canRename();
  }

  override canDrop(transfer: NodeTransfer): boolean {
    const folder = this.dataObject.resource;
    if (!folder.isFolder || transfer.nodes.length === 0) return false;
    return transfer.nodes.every(
      (n) =>
        n instanceof DataNode &&
        n !== this &&
        (transfer.operation === 'copy' ? !n.dataObject.resource.isFolder : true),
    );
  }

  override async drop(transfer: NodeTransfer): Promise<void> {
    const folder = this.dataObject.resource;
    for (const node of transfer.nodes) {
      if (!(node instanceof DataNode)) continue;
      const source = node.dataObject.resource;
      if (transfer.operation === 'copy') {
        await folder.createFile(await this.freeName(untracked(source.name)), await source.read());
      } else {
        await source.moveTo(folder);
      }
    }
  }

  /** `name`, or `name (2)`, `name (3)`… if the folder already has it. */
  private async freeName(name: string): Promise<string> {
    const taken = new Set(
      (await this.dataObject.resource.children()).map((c) => untracked(c.name)),
    );
    if (!taken.has(name)) return name;
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    for (let i = 2; ; i++) {
      const candidate = `${stem} (${String(i)})${ext}`;
      if (!taken.has(candidate)) return candidate;
    }
  }
}
