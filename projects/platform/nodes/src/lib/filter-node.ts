import { computed, Signal, untracked } from '@angular/core';
import { Lookup } from '@meridian/core';
import { ActionRef } from './action-ref';
import { Children, ClipboardData, Node, NodeTransfer } from './node';
import { PropertySet } from './property';

/** What a {@link FilterNode} is created with. */
export interface FilterNodeOptions {
  /** Replaces the original's lookup. */
  readonly lookup?: Lookup;
  /** Replaces the original's children. By default they are filtered and wrapped. */
  readonly children?: Children;
  /** Which children to show, at every level. Defaults to all. */
  readonly filter?: (node: Node) => boolean;
  /** Wraps each shown child. Defaults to a `FilterNode` with the same filter. */
  readonly wrap?: (node: Node) => Node;
}

/**
 * A node that presents another one: the `FilterNode` equivalent. It shares the original's display
 * signals and delegates every method to it. Subclass it to decorate the original (override
 * `actions` or `propertySets` and call `super`), and pass `filter` to hide some of its children.
 */
export class FilterNode extends Node {
  constructor(
    readonly original: Node,
    options: FilterNodeOptions = {},
  ) {
    const filter = options.filter ?? (() => true);
    const wrap = options.wrap ?? ((node: Node) => new FilterNode(node, { filter }));
    super({
      name: original.name,
      displayName: original.displayName,
      htmlDisplayName: original.htmlDisplayName,
      icon: original.icon,
      shortDescription: original.shortDescription,
      lookup: options.lookup ?? original.lookup,
      children:
        options.children ??
        (original.children.isLeaf
          ? Children.LEAF
          : new FilterChildren(original.children, filter, wrap)),
    });
  }

  override isDestroyed(): boolean {
    return this.original.isDestroyed();
  }

  override actions(context: boolean): readonly ActionRef[] {
    return this.original.actions(context);
  }

  override preferredAction(): ActionRef {
    return this.original.preferredAction();
  }

  override propertySets(): readonly PropertySet[] {
    return this.original.propertySets();
  }

  override canRename(): boolean {
    return this.original.canRename();
  }

  override setName(name: string): void | Promise<void> {
    return this.original.setName(name);
  }

  override canDestroy(): boolean {
    return this.original.canDestroy();
  }

  override destroy(): void | Promise<void> {
    return this.original.destroy();
  }

  override canCopy(): boolean {
    return this.original.canCopy();
  }

  override canCut(): boolean {
    return this.original.canCut();
  }

  override clipboardData(): ClipboardData | null {
    return this.original.clipboardData();
  }

  override canDrop(transfer: NodeTransfer, index?: number): boolean {
    return this.original.canDrop(unwrap(transfer), this.originalIndex(index));
  }

  override drop(transfer: NodeTransfer, index?: number): void | Promise<void> {
    return this.original.drop(unwrap(transfer), this.originalIndex(index));
  }

  override refresh(): void | Promise<void> {
    return this.original.refresh();
  }

  /** Maps an index among the shown children to one among the original's children. */
  private originalIndex(index: number | undefined): number | undefined {
    if (index === undefined || !(this.children instanceof FilterChildren)) return index;
    return this.children.originalIndex(index);
  }
}

/** Dropping filter nodes transfers their originals. */
function unwrap(transfer: NodeTransfer): NodeTransfer {
  return {
    ...transfer,
    nodes: transfer.nodes.map((n) => (n instanceof FilterNode ? n.original : n)),
  };
}

/** The filtered, wrapped children of a filter node. */
class FilterChildren extends Children {
  override readonly async: boolean;
  override readonly loading: Signal<boolean>;
  override readonly loaded: Signal<boolean>;
  override readonly error: Signal<unknown>;
  private readonly wrapped = new WeakMap<Node, Node>();
  private readonly shown: Signal<readonly Node[]>;
  readonly nodes: Signal<readonly Node[]>;

  constructor(
    private readonly source: Children,
    filter: (node: Node) => boolean,
    wrap: (node: Node) => Node,
  ) {
    super();
    this.async = source.async;
    this.loading = source.loading;
    this.loaded = source.loaded;
    this.error = source.error;
    this.shown = computed(() => source.nodes().filter(filter));
    this.nodes = computed(() => {
      const nodes = this.shown().map((original) => {
        let node = this.wrapped.get(original);
        if (!node) {
          node = wrap(original);
          this.wrapped.set(original, node);
        }
        return node;
      });
      this.adopt(nodes);
      return nodes.filter((n) => !n.isDestroyed());
    });
  }

  override load(): void {
    this.source.load();
  }

  override async ensureLoaded(): Promise<readonly Node[]> {
    await this.source.ensureLoaded();
    return untracked(this.nodes);
  }

  override refresh(): void {
    this.source.refresh();
  }

  originalIndex(index: number): number {
    const shown = untracked(this.shown);
    const all = untracked(this.source.nodes);
    const target = shown[index];
    return target ? all.indexOf(target) : all.length;
  }
}
