import { computed, isSignal, Signal, signal, untracked, WritableSignal } from '@angular/core';
import { Lookup, LookupProvider, Lookups } from '@meridian/core';
import { ActionRef } from './action-ref';
import { PropertySet } from './property';

/** What a drag or a paste does with the transferred nodes. */
export type DropOperation = 'copy' | 'move' | 'link';

/** Nodes being dragged, or on the node clipboard. */
export interface NodeTransfer {
  readonly nodes: readonly Node[];
  readonly operation: DropOperation;
}

/** A node's data for the system clipboard, by MIME type, for example `{ 'text/plain': 'Acme' }`. */
export type ClipboardData = Readonly<Record<string, string>>;

/** What a {@link Node} is created with. Every option has a default. */
export interface NodeOptions {
  /** The programmatic name. Defaults to the display name. */
  readonly name?: string | WritableSignal<string>;
  readonly displayName?: string | WritableSignal<string>;
  /**
   * A display name with simple markup (`<b>`, `<i>`, `<font color>`), shown instead of the plain
   * one. Angular sanitises it.
   */
  readonly htmlDisplayName?: string | null | WritableSignal<string | null>;
  /** An icon name from the `Icons` registry folder. */
  readonly icon?: string | null | WritableSignal<string | null>;
  /** The tooltip. */
  readonly shortDescription?: string | WritableSignal<string>;
  readonly children?: Children;
  readonly lookup?: Lookup;
  /** The node's actions, or a function of `context` (see {@link Node.actions}) giving them. */
  readonly actions?: readonly ActionRef[] | ((context: boolean) => readonly ActionRef[]);
  readonly preferredAction?: ActionRef;
  readonly propertySets?: readonly PropertySet[];
  /** Whether the node accepts a drop or paste; see {@link Node.canDrop}. */
  readonly canDrop?: (transfer: NodeTransfer, index?: number) => boolean;
  /** Accepts a drop or paste; see {@link Node.drop}. */
  readonly drop?: (transfer: NodeTransfer, index?: number) => void | Promise<void>;
  /** Reloads what the node shows; see {@link Node.refresh}. */
  readonly refresh?: () => void | Promise<void>;
}

/** The children list each node is in; the owner of that list is the node's parent. */
const parents = new WeakMap<Node, Children>();

/**
 * A node: the presentation of one object in explorer views and the property sheet, the
 * `org.openide.nodes.Node` equivalent.
 *
 * Everything shown is a signal, so views update when a node changes. A node's {@link Node.lookup}
 * carries its capabilities and domain object; while an explorer view is active, the selected
 * nodes and their lookups are the global context that actions and the Properties view follow.
 *
 * Every method has a default, so a node can be created directly (`new Node({ … })`) or by
 * subclassing and overriding the behaviour it needs.
 */
export class Node implements LookupProvider {
  readonly name: WritableSignal<string>;
  readonly displayName: WritableSignal<string>;
  readonly htmlDisplayName: WritableSignal<string | null>;
  readonly icon: WritableSignal<string | null>;
  readonly shortDescription: WritableSignal<string>;
  readonly lookup: Lookup;
  readonly children: Children;
  private readonly destroyedState = signal(false);
  private readonly options: NodeOptions;

  constructor(options: NodeOptions = {}) {
    this.options = options;
    this.displayName = writable(options.displayName, '');
    this.name = isSignal(options.name)
      ? options.name
      : signal(options.name ?? untracked(this.displayName));
    this.htmlDisplayName = writable(options.htmlDisplayName, null);
    this.icon = writable(options.icon, null);
    this.shortDescription = writable(options.shortDescription, '');
    this.lookup = options.lookup ?? Lookups.empty();
    this.children = options.children ?? Children.LEAF;
    adopt(this.children, this);
  }

  /** The node whose children include this one, or `null` for a root. Not reactive. */
  get parent(): Node | null {
    const container = parents.get(this);
    return container ? (owners.get(container) ?? null) : null;
  }

  /** Whether the node has been destroyed. Destroyed nodes disappear from their parent. */
  isDestroyed(): boolean {
    return this.destroyedState();
  }

  /** The actions of the node's context menu (`context: true`) or of other presenters. */
  actions(context: boolean): readonly ActionRef[] {
    const actions = this.options.actions;
    return typeof actions === 'function' ? actions(context) : (actions ?? []);
  }

  /** The action run on double-click or Enter, or `null`. */
  preferredAction(): ActionRef {
    return this.options.preferredAction ?? null;
  }

  /** The node's properties, for the property sheet and the outline view. */
  propertySets(): readonly PropertySet[] {
    return this.options.propertySets ?? [];
  }

  canRename(): boolean {
    return false;
  }

  /** Renames the node. Throws (or rejects) with a message for the user if the name is invalid. */
  setName(name: string): void | Promise<void> {
    this.name.set(name);
    this.displayName.set(name);
  }

  canDestroy(): boolean {
    return false;
  }

  /** Destroys the node, for example by deleting its object. It disappears from its parent. */
  destroy(): void | Promise<void> {
    this.destroyedState.set(true);
  }

  canCopy(): boolean {
    return false;
  }

  canCut(): boolean {
    return false;
  }

  /** Data for the system clipboard when the node is copied or cut. */
  clipboardData(): ClipboardData | null {
    return { 'text/plain': this.displayName() };
  }

  /**
   * Whether the node accepts `transfer` (dragged nodes, or nodes pasted from the node clipboard),
   * either into itself or, with `index`, as children before position `index`.
   */
  canDrop(transfer: NodeTransfer, index?: number): boolean {
    return this.options.canDrop?.(transfer, index) ?? false;
  }

  /** Accepts `transfer`. Only called when {@link Node.canDrop} returned `true`. */
  drop(transfer: NodeTransfer, index?: number): void | Promise<void> {
    return this.options.drop?.(transfer, index);
  }

  /**
   * Refresh: reloads what the node shows. By default its children are computed again; a node
   * over a data source can reload the source instead.
   */
  refresh(): void | Promise<void> {
    if (this.options.refresh) return this.options.refresh();
    this.children.refresh();
  }
}

function writable<T>(value: T | WritableSignal<T> | undefined, fallback: T): WritableSignal<T> {
  if (isSignal(value)) return value;
  return signal(value ?? fallback);
}

const owners = new WeakMap<Children, Node>();

function adopt(children: Children, node: Node): void {
  if (children.isLeaf) return;
  const owner = owners.get(children);
  if (owner && owner !== node) {
    throw new Error(`These children already belong to the node "${owner.name()}".`);
  }
  owners.set(children, node);
}

/**
 * The children of a {@link Node}: none ({@link Children.LEAF}), a list
 * ({@link Children.array}), or computed from keys by a {@link ChildFactory}
 * ({@link Children.create}).
 *
 * Children are lazy: {@link Children.nodes} is empty until a view (or code) calls
 * {@link Children.load}, typically when the node is expanded.
 */
export abstract class Children {
  /** No children: the node is a leaf. */
  static get LEAF(): Children {
    return leaf;
  }

  /** Children computed from the keys of `factory`. */
  static create<K>(factory: ChildFactory<K>, options: { readonly async?: boolean } = {}): Children {
    return new FactoryChildren(factory, options.async ?? false);
  }

  /** A list of children that code adds to and removes from. */
  static array(...nodes: Node[]): ArrayChildren {
    return new ArrayChildren(nodes);
  }

  /** Whether the node can have children. */
  readonly isLeaf: boolean = false;

  /** Whether views show a "Please wait…" placeholder while the children load. */
  readonly async: boolean = false;

  /** The current children, without destroyed nodes. Empty until loaded. */
  abstract readonly nodes: Signal<readonly Node[]>;

  /** Whether the children are being computed. */
  readonly loading: Signal<boolean> = signal(false).asReadonly();

  /** Whether {@link Children.load} has been called. */
  readonly loaded: Signal<boolean> = signal(true).asReadonly();

  /** Why computing the children failed, or `null`. */
  readonly error: Signal<unknown> = signal(null).asReadonly();

  /** Starts computing the children, once. Call it from code, not from a `computed`. */
  load(): void {
    // Nothing to compute by default.
  }

  /** Loads the children and resolves to them once they are known (or loading failed). */
  ensureLoaded(): Promise<readonly Node[]> {
    this.load();
    return Promise.resolve(untracked(this.nodes));
  }

  /** Computes the children again, if they have been loaded. */
  refresh(): void {
    // Nothing to compute by default.
  }

  /** The child named `name`, or `null`. Reads signals. */
  findChild(name: string): Node | null {
    return this.nodes().find((n) => n.name() === name) ?? null;
  }

  /** The node these children belong to, or `null`. */
  protected get owner(): Node | null {
    return owners.get(this) ?? null;
  }

  /** Records that `nodes` are among these children. */
  protected adopt(nodes: readonly Node[]): void {
    for (const node of nodes) parents.set(node, this);
  }

  /** Records that `nodes` are no longer among these children. */
  protected release(nodes: readonly Node[]): void {
    for (const node of nodes) {
      if (parents.get(node) === this) parents.delete(node);
    }
  }
}

class LeafChildren extends Children {
  override readonly isLeaf = true;
  readonly nodes: Signal<readonly Node[]> = signal<readonly Node[]>([]).asReadonly();
}

const leaf: Children = new LeafChildren();

/** Children held in a list: see {@link Children.array}. */
export class ArrayChildren extends Children {
  private readonly list: WritableSignal<readonly Node[]>;
  readonly nodes: Signal<readonly Node[]>;

  constructor(nodes: readonly Node[] = []) {
    super();
    this.adopt(nodes);
    this.list = signal(nodes);
    this.nodes = computed(() => this.list().filter((n) => !n.isDestroyed()));
  }

  /** Appends `nodes`, or inserts them before `index`. */
  add(nodes: readonly Node[], index?: number): void {
    this.adopt(nodes);
    this.list.update((list) => {
      const at = index === undefined ? list.length : Math.max(0, Math.min(index, list.length));
      return [...list.slice(0, at), ...nodes, ...list.slice(at)];
    });
  }

  remove(...nodes: Node[]): void {
    this.release(nodes);
    this.list.update((list) => list.filter((n) => !nodes.includes(n)));
  }

  /** Replaces every child. */
  set(nodes: readonly Node[]): void {
    this.release(untracked(this.list).filter((n) => !nodes.includes(n)));
    this.adopt(nodes);
    this.list.set(nodes);
  }
}

/** What {@link ChildFactory.createKeys} returns: keys, a promise of them, or a stream of them. */
export type KeysResult<K> = readonly K[] | Promise<readonly K[]> | Subscribable<readonly K[]>;

/** The part of an RxJS `Observable` that a {@link ChildFactory} needs. */
export interface Subscribable<T> {
  subscribe(observer: {
    next: (value: T) => void;
    error: (error: unknown) => void;
    complete: () => void;
  }): { unsubscribe(): void };
}

const refreshers = new WeakMap<ChildFactory<unknown>, Set<() => void>>();

/**
 * Computes children from keys: the `ChildFactory` equivalent. {@link ChildFactory.createKeys}
 * returns the keys (for example the ids of a query's results), and {@link ChildFactory.createNode}
 * makes the nodes for one key. A refresh reuses the nodes of keys that are still present, so
 * views keep their selection and expansion.
 */
export abstract class ChildFactory<K> {
  /** The keys. `signal` aborts when the keys are no longer needed (a refresh, or disposal). */
  abstract createKeys(signal: AbortSignal): KeysResult<K>;

  /** The node or nodes for `key`, or `null` for none. */
  abstract createNode(key: K): Node | readonly Node[] | null;

  /** The identity of a key when matching keys across refreshes. Defaults to the key itself. */
  keyId(key: K): unknown {
    return key;
  }

  /** Computes the keys again, in every {@link Children} created from this factory. */
  refresh(): void {
    for (const refresh of refreshers.get(this) ?? []) refresh();
  }
}

class FactoryChildren<K> extends Children {
  override readonly async: boolean;
  private readonly list = signal<readonly Node[]>([]);
  private readonly busy = signal(false);
  private readonly started = signal(false);
  private readonly failure = signal<unknown>(null);
  readonly nodes: Signal<readonly Node[]> = computed(() =>
    this.list().filter((n) => !n.isDestroyed()),
  );
  override readonly loading: Signal<boolean> = this.busy.asReadonly();
  override readonly loaded: Signal<boolean> = this.started.asReadonly();
  override readonly error: Signal<unknown> = this.failure.asReadonly();
  private cache = new Map<unknown, readonly Node[]>();
  private abort: AbortController | null = null;
  private subscription: { unsubscribe(): void } | null = null;
  private waiters: ((nodes: readonly Node[]) => void)[] = [];

  constructor(
    private readonly factory: ChildFactory<K>,
    async: boolean,
  ) {
    super();
    this.async = async;
    const set = refreshers.get(factory) ?? new Set();
    set.add(() => {
      this.refresh();
    });
    refreshers.set(factory, set);
  }

  override load(): void {
    if (untracked(this.started)) return;
    this.started.set(true);
    this.fetch();
  }

  override ensureLoaded(): Promise<readonly Node[]> {
    this.load();
    if (!untracked(this.busy)) return Promise.resolve(untracked(this.nodes));
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  override refresh(): void {
    if (untracked(this.started)) this.fetch();
  }

  private fetch(): void {
    this.abort?.abort();
    this.subscription?.unsubscribe();
    this.subscription = null;
    const abort = new AbortController();
    this.abort = abort;
    this.busy.set(true);
    this.failure.set(null);
    const current = () => this.abort === abort;
    let result: KeysResult<K>;
    try {
      result = this.factory.createKeys(abort.signal);
    } catch (error) {
      this.fail(error);
      return;
    }
    if (isKeyArray(result)) {
      this.apply(result, true);
    } else if (result instanceof Promise) {
      result.then(
        (keys) => {
          if (current()) this.apply(keys, true);
        },
        (error: unknown) => {
          if (current()) this.fail(error);
        },
      );
    } else {
      this.subscription = result.subscribe({
        next: (keys) => {
          if (current()) this.apply(keys, false);
        },
        error: (error) => {
          if (current()) this.fail(error);
        },
        complete: () => {
          if (current()) this.finish();
        },
      });
    }
  }

  private apply(keys: readonly K[], done: boolean): void {
    const next = new Map<unknown, readonly Node[]>();
    const nodes: Node[] = [];
    for (const key of keys) {
      const id = this.factory.keyId(key);
      const created = next.get(id) ?? this.cache.get(id) ?? toNodes(this.factory.createNode(key));
      if (!next.has(id)) nodes.push(...created);
      next.set(id, created);
    }
    this.release([...this.cache].flatMap(([id, old]) => (next.has(id) ? [] : old)));
    this.cache = next;
    this.adopt(nodes);
    this.list.set(nodes);
    if (done) this.finish();
    else this.notify();
  }

  private fail(error: unknown): void {
    this.failure.set(error);
    this.finish();
  }

  private finish(): void {
    this.busy.set(false);
    this.notify();
  }

  private notify(): void {
    const nodes = untracked(this.nodes);
    for (const resolve of this.waiters.splice(0)) resolve(nodes);
  }
}

function isKeyArray<K>(result: KeysResult<K>): result is readonly K[] {
  return Array.isArray(result);
}

function toNodes(created: Node | readonly Node[] | null): readonly Node[] {
  if (created === null) return [];
  return created instanceof Node ? [created] : created;
}
