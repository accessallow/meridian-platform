import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import { ContextMenuService } from '@meridian/actions';
import { I18nService, msg } from '@meridian/core';
import { Node } from '@meridian/nodes';
import { ViewContext, ViewStatePartHandle } from '@meridian/windows';
import { ExplorerManager, ExplorerViewHandle } from '../explorer-manager';
import { NodeActions } from '../node-actions';
import { dropZone, DropZone, NodeDrag } from './node-drag';
import { RowNavigation } from './row-navigation';
import { flattenTree, isExpandable, isWithin, NodeRow } from './rows';
import { VirtualViewport } from '@meridian/ui';

/** What a view configures its {@link TreeController} with. */
export interface TreeControllerOptions {
  /**
   * `tree` shows the root context (or its children) and expands; `flat` shows the children of
   * the explored context, and activating a node with children explores into it.
   */
  readonly shape: 'tree' | 'flat';
  readonly rootVisible?: () => boolean;
  readonly multiple: () => boolean;
  readonly sort?: () => ((nodes: readonly Node[]) => readonly Node[]) | null;
  readonly columns?: () => number;
  /**
   * The virtual viewport, for views that virtualise. With `columns`, its rows are lines of
   * `columns` items.
   */
  readonly viewport?: () => VirtualViewport | undefined;
  /** Focuses the view's focusable element. */
  readonly focus: () => void;
  /** The point at which the keyboard opens the context menu for row `index`. */
  readonly menuPoint: (index: number) => { x: number; y: number };
  /**
   * For `tree` views inside a window-system view: the key the expanded nodes are saved under in
   * the view's state. An empty string does not save them.
   */
  readonly stateKey?: () => string;
}

/** The names from the root down to a node, without the root's own. */
type NodePath = readonly string[];

let nextView = 0;

/**
 * The behaviour shared by the row-based explorer views: rows from the manager's root or explored
 * context, expansion, selection and keyboard navigation, in-place rename, drag and drop, the
 * context menu and the preferred action. Create it in a component's field initialiser.
 */
export class TreeController {
  readonly manager = inject(ExplorerManager);
  private readonly nodeActions = inject(NodeActions);
  private readonly contextMenus = inject(ContextMenuService);
  private readonly drag = inject(NodeDrag);
  private readonly i18n = inject(I18nService);
  private readonly view = inject(ViewContext, { optional: true });
  private readonly idPrefix = `mp-explorer-${String(++nextView)}-`;
  /** Saved expanded nodes that have not loaded yet. */
  private readonly pendingPaths = signal<readonly NodePath[]>([]);

  readonly expanded = signal<ReadonlySet<Node>>(new Set());
  /** The node being renamed in place. */
  readonly renaming = signal<Node | null>(null);
  /** The row under a drag that would accept it, and where. */
  readonly dropTarget = signal<{ readonly node: Node; readonly zone: DropZone } | null>(null);
  readonly pleaseWait = this.i18n.text(msg('meridian.explorer.pleaseWait'));
  readonly loadFailed = this.i18n.text(msg('meridian.explorer.loadFailed'));

  readonly rows: Signal<readonly NodeRow[]>;
  /** The rows to render: all of them, or the viewport's range. */
  readonly visibleRows: Signal<readonly NodeRow[]>;
  readonly navigation: RowNavigation;
  /** The DOM id of the focused row, for `aria-activedescendant`. */
  readonly activeId: Signal<string | null>;

  private readonly handle: ExplorerViewHandle = {
    rename: (node) => {
      this.startRename(node);
    },
    selectAll: () => {
      this.navigation.selectAll();
    },
  };

  constructor(private readonly options: TreeControllerOptions) {
    const rootVisible = options.rootVisible ?? (() => true);
    this.rows = computed(() => {
      const sort = options.sort?.() ?? null;
      if (options.shape === 'flat') {
        const explored = this.manager.exploredContext();
        return explored ? flattenTree(explored.children.nodes(), new Set(), sort) : [];
      }
      const root = this.manager.rootContext();
      if (!root) return [];
      return flattenTree(rootVisible() ? [root] : root.children.nodes(), this.expanded(), sort);
    });
    this.visibleRows = computed(() => {
      const viewport = options.viewport?.();
      if (!viewport) return this.rows();
      const { start, end } = viewport.range();
      const columns = this.columns();
      return this.rows().slice(start * columns, end * columns);
    });
    this.navigation = new RowNavigation({
      rows: this.rows,
      manager: this.manager,
      multiple: options.multiple,
      ...(options.columns ? { columns: options.columns } : {}),
      pageSize: () => (options.viewport?.()?.pageSize() ?? 10) * this.columns(),
      expand: (node) => {
        this.expand(node);
      },
      collapse: (node) => {
        this.collapse(node);
      },
      activate: (node) => {
        void this.activate(node);
      },
      reveal: (index) => options.viewport?.()?.reveal(Math.floor(index / this.columns())),
    });
    this.activeId = computed(() => {
      const index = this.navigation.focusedIndex();
      const row = this.rows()[index];
      return row ? this.idOf(row) : null;
    });

    // Load what is shown: the explored context's children, or the root (expanded) or its children.
    effect(() => {
      const shown =
        options.shape === 'flat' ? this.manager.exploredContext() : this.manager.rootContext();
      const visible = rootVisible();
      untracked(() => {
        if (!shown) return;
        shown.children.load();
        if (options.shape === 'tree' && visible) this.expand(shown);
      });
    });

    if (options.shape === 'tree') this.persistExpansion(options.stateKey ?? (() => ''));

    const detach = this.manager.attachView(this.handle);
    inject(DestroyRef).onDestroy(detach);
  }

  /** Items per line: one, or the view's `columns`. */
  columns(): number {
    return Math.max(1, this.options.columns?.() ?? 1);
  }

  /** The DOM id of a row. */
  idOf(row: NodeRow): string {
    return this.idPrefix + row.key;
  }

  isExpanded(node: Node): boolean {
    return this.expanded().has(node);
  }

  /** Expands `node`, loading its children. */
  expand(node: Node): void {
    if (node.children.isLeaf) return;
    node.children.load();
    this.expanded.update((set) => (set.has(node) ? set : new Set(set).add(node)));
  }

  /** Collapses `node`. A focused row inside it passes the focus to `node`. */
  collapse(node: Node): void {
    if (!untracked(this.expanded).has(node)) return;
    this.expanded.update((set) => {
      const next = new Set(set);
      next.delete(node);
      return next;
    });
    const focused = untracked(this.navigation.focused);
    if (focused && focused !== node && isWithin(focused, node)) {
      this.navigation.focusNode(node, false);
    }
  }

  toggle(node: Node): void {
    if (untracked(this.expanded).has(node)) this.collapse(node);
    else this.expand(node);
  }

  /** Expands every node down to `depth` levels (loading children as it goes). */
  async expandAll(depth = Number.POSITIVE_INFINITY): Promise<void> {
    const root = untracked(this.manager.rootContext);
    if (!root) return;
    const visit = async (node: Node, level: number): Promise<void> => {
      if (level > depth || node.children.isLeaf) return;
      this.expand(node);
      for (const child of await node.children.ensureLoaded()) await visit(child, level + 1);
    };
    await visit(root, 0);
  }

  /**
   * The paths of the expanded nodes below the root, which the view's state keeps across
   * reloads. Restored paths expand as their nodes load. A collapsed node keeps the expanded
   * nodes inside it, as it does within a session.
   */
  private persistExpansion(stateKey: () => string): void {
    const view = this.view;
    if (!view) return;
    let part: ViewStatePartHandle | null = null;
    effect((onCleanup) => {
      const key = stateKey();
      if (!key) return;
      part = untracked(() =>
        view.persistPart(`explorer.${key}`, {
          save: () => this.expandedPaths(),
          restore: (state) => {
            this.pendingPaths.set(readPaths(state));
          },
        }),
      );
      onCleanup(() => {
        part?.dispose();
        part = null;
      });
    });
    effect(() => {
      // Renaming an expanded node, or one above it, changes the saved paths too.
      for (const node of this.expanded()) {
        for (let current: Node | null = node; current; current = current.parent) current.name();
      }
      untracked(() => part?.changed());
    });
    effect(() => {
      const paths = this.pendingPaths();
      const root = this.manager.rootContext();
      if (!root || paths.length === 0) return;
      const waiting = paths.filter((path) => !this.restorePath(root, path));
      if (waiting.length !== paths.length) {
        untracked(() => {
          this.pendingPaths.set(waiting);
        });
      }
    });
  }

  private expandedPaths(): NodePath[] {
    const root = untracked(this.manager.rootContext);
    if (!root) return [];
    const paths: NodePath[] = [];
    for (const node of untracked(this.expanded)) {
      const names: string[] = [];
      let current: Node | null = node;
      while (current && current !== root) {
        names.unshift(untracked(current.name));
        current = current.parent;
      }
      // Nodes that left the tree have no path to the root.
      if (current === root && names.length > 0) paths.push(names);
    }
    return paths;
  }

  /**
   * Expands the node at `path` once it has loaded. Reads the children it passes, so the calling
   * effect runs again as they load. Resolves to whether the path is done with: expanded, or
   * no longer in the tree.
   */
  private restorePath(root: Node, path: NodePath): boolean {
    let node = root;
    for (const name of path) {
      const children = node.children;
      if (children.isLeaf) return true;
      if (!children.loaded()) {
        untracked(() => {
          children.load();
        });
        return false;
      }
      const next = children.nodes().find((child) => untracked(child.name) === name);
      if (!next) return !children.loading();
      node = next;
    }
    untracked(() => {
      this.expand(node);
    });
    return true;
  }

  /** Enter or double-click: the preferred action; otherwise expand, collapse or explore. */
  async activate(node: Node): Promise<void> {
    if (await this.nodeActions.performPreferred(node)) return;
    if (!untracked(() => isExpandable(node))) return;
    if (this.options.shape === 'flat') {
      this.manager.setExploredContext(node);
      this.navigation.focused.set(null);
    } else {
      this.toggle(node);
    }
  }

  /** Explores the parent of the explored context (flat views), selecting where it came from. */
  up(): void {
    const explored = untracked(this.manager.exploredContext);
    const parent = explored?.parent;
    if (!explored || !parent || explored === untracked(this.manager.rootContext)) return;
    this.manager.setExploredContext(parent, [explored]);
    this.navigation.focused.set(explored);
  }

  onFocus(): void {
    this.manager.attachView(this.handle);
    this.navigation.ensureFocus();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Backspace' && this.options.shape === 'flat') {
      event.preventDefault();
      this.up();
      return;
    }
    if (this.navigation.keydown(event)) event.preventDefault();
  }

  onClick(row: NodeRow, event: MouseEvent): void {
    this.navigation.click(row, event);
  }

  onDoubleClick(row: NodeRow): void {
    if (row.kind === 'node') void this.activate(row.node);
  }

  onTwistyClick(row: NodeRow, event: MouseEvent): void {
    event.stopPropagation();
    this.toggle(row.node);
  }

  onContextMenu(row: NodeRow, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.navigation.prepareContextMenu(row);
    this.openMenu({ x: event.clientX, y: event.clientY }, event.target);
  }

  /** Shift+F10 or the ContextMenu key: the menu of the selection, at the focused row. */
  onKeyboardContextMenu(event: Event): void {
    event.preventDefault();
    this.navigation.ensureFocus();
    const index = untracked(this.navigation.focusedIndex);
    const row = untracked(this.rows)[index];
    if (row) this.navigation.prepareContextMenu(row);
    this.openMenu(this.options.menuPoint(Math.max(index, 0)), event.target);
  }

  private openMenu(point: { x: number; y: number }, target: EventTarget | null): void {
    const items = this.nodeActions.menuItems(untracked(this.manager.selectedNodes));
    if (items.length === 0) return;
    this.contextMenus.open(point, items, {
      restoreFocus: target instanceof HTMLElement ? target : null,
    });
  }

  startRename(node: Node): void {
    if (!node.canRename()) return;
    this.navigation.focusNode(node, false);
    this.renaming.set(node);
  }

  async finishRename(node: Node, name: string | null): Promise<void> {
    this.renaming.set(null);
    this.options.focus();
    if (name === null || name === untracked(node.displayName)) return;
    try {
      await node.setName(name);
    } catch (error) {
      this.manager.reportError(this.i18n.format(msg('meridian.explorer.renameFailed')), error);
    }
  }

  canDrag(row: NodeRow): boolean {
    return row.kind === 'node' && (row.node.canCopy() || row.node.canCut());
  }

  onDragStart(row: NodeRow, event: DragEvent): void {
    const selected = untracked(this.navigation.selected);
    const nodes = selected.has(row.node) ? untracked(this.manager.selectedNodes) : [row.node];
    if (!this.drag.start(nodes, event)) event.preventDefault();
  }

  onDragOver(row: NodeRow, event: DragEvent): void {
    const zone = dropZone(event, row.node);
    const plan = this.drag.plan(row.node, zone, event);
    if (!plan) {
      this.dropTarget.set(null);
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = plan.transfer.operation;
    const current = untracked(this.dropTarget);
    if (current?.node !== row.node || current.zone !== zone) {
      this.dropTarget.set({ node: row.node, zone });
    }
  }

  onDragLeave(row: NodeRow): void {
    if (untracked(this.dropTarget)?.node === row.node) this.dropTarget.set(null);
  }

  async onDrop(row: NodeRow, event: DragEvent): Promise<void> {
    const plan = this.drag.plan(row.node, dropZone(event, row.node), event);
    this.dropTarget.set(null);
    this.drag.end();
    if (!plan) return;
    event.preventDefault();
    try {
      await plan.target.drop(plan.transfer, plan.index);
      if (plan.index === undefined) this.expand(plan.target);
    } catch (error) {
      this.manager.reportError(this.i18n.format(msg('meridian.explorer.dropFailed')), error);
    }
  }

  onDragEnd(): void {
    this.dropTarget.set(null);
    this.drag.end();
  }
}

/** The expanded paths in a saved view state, ignoring anything malformed. */
function readPaths(state: unknown): NodePath[] {
  if (!Array.isArray(state)) return [];
  return state.filter(
    (path): path is string[] =>
      Array.isArray(path) && path.length > 0 && path.every((name) => typeof name === 'string'),
  );
}
