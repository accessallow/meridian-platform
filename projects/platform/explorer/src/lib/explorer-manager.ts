import { DestroyRef, inject, Injectable, Signal, signal, untracked } from '@angular/core';
import { ActionMap, CallbackKeys } from '@meridian/actions';
import {
  I18nService,
  LogService,
  Lookup,
  LookupBase,
  LookupKey,
  msg,
  PreferencesService,
  StatusDisplayer,
} from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { Node, NodeClipboard } from '@meridian/nodes';
import { ViewContext } from '@meridian/windows';

/**
 * Decides whether a selection may change. Return `false` to keep the current selection, for
 * example while an editor bound to the selected node holds an invalid value.
 */
export type SelectionVeto = (next: readonly Node[], current: readonly Node[]) => boolean;

/** What the explorer view that has the focus does for its manager. */
export interface ExplorerViewHandle {
  /** Starts renaming `node` in place. */
  rename(node: Node): void;
  /** Selects everything the view shows. */
  selectAll(): void;
}

/**
 * The selection model shared by explorer views: the `ExplorerManager` equivalent.
 *
 * Provide it in a component's `providers`; every explorer view inside shares it, which replaces
 * NetBeans' `ExplorerManager.Provider` lookup with Angular's element injectors.
 *
 * Inside a window-system view the manager also:
 * - makes its selection the view's activated nodes, so the selected nodes and their lookups are
 *   the global context while the view is active, and
 * - handles the Delete, Rename, Copy, Cut, Paste, Refresh and Select All callback actions in the
 *   view's action map.
 */
@Injectable()
export class ExplorerManager {
  private readonly view = inject(ViewContext, { optional: true });
  private readonly clipboard = inject(NodeClipboard);
  private readonly logger = inject(LogService).forSource('meridian.explorer');
  private readonly status = inject(StatusDisplayer, { optional: true });
  private readonly dialogs = inject(DialogDisplayer);
  private readonly i18n = inject(I18nService);
  /** The user's choice (Options › General › Ask before deleting). */
  private readonly askBeforeDeleting = inject(PreferencesService)
    .forModule('meridian.explorer')
    .get('confirmDelete', true);
  private readonly root = signal<Node | null>(null);
  private readonly explored = signal<Node | null>(null);
  private readonly selection = signal<readonly Node[]>([]);
  private readonly vetoes = new Set<SelectionVeto>();
  private readonly handles = signal<readonly ExplorerViewHandle[]>([]);

  /** The root of what the views show. */
  readonly rootContext: Signal<Node | null> = this.root.asReadonly();
  /** The node whose children list, icon and choice views show. */
  readonly exploredContext: Signal<Node | null> = this.explored.asReadonly();
  /** The selected nodes, in selection order. */
  readonly selectedNodes: Signal<readonly Node[]> = this.selection.asReadonly();
  /** Whether Delete asks for confirmation first. Default `true`. */
  readonly confirmDelete = signal(true);

  constructor() {
    if (this.view) {
      const removers = installExplorerActions(this, this.view.actionMap, this.clipboard);
      inject(DestroyRef).onDestroy(() => {
        for (const remove of removers) remove();
      });
    }
  }

  /**
   * Asks whether to delete `nodes`, unless {@link confirmDelete} or the user's `confirmDelete`
   * preference of `meridian.explorer` is off. Resolves with the answer.
   */
  async confirmDeletion(nodes: readonly Node[]): Promise<boolean> {
    if (!untracked(this.confirmDelete) || !untracked(this.askBeforeDeleting)) return true;
    if (nodes.length === 0) return true;
    const [first] = nodes;
    const message =
      nodes.length === 1 && first
        ? msg('meridian.explorer.confirmDeleteOne', { name: untracked(first.displayName) })
        : msg('meridian.explorer.confirmDeleteMany', { count: nodes.length });
    const answer = await this.dialogs.notify(
      new NotifyDescriptor.Confirmation(this.i18n.format(message), {
        title: msg('meridian.explorer.confirmDeleteTitle'),
        optionType: 'yesNo',
      }),
    );
    return answer === 'yes';
  }

  /** Shows `root`: it becomes the explored context too, and the selection is cleared. */
  setRootContext(root: Node | null): void {
    this.root.set(root);
    this.explored.set(root);
    this.setSelection([]);
  }

  /** Explores `node` (for list, icon and choice views) and selects `selection`. */
  setExploredContext(node: Node | null, selection: readonly Node[] = []): void {
    this.explored.set(node);
    this.setSelectedNodes(selection);
  }

  /**
   * Selects `nodes`, unless a veto refuses. Returns whether the selection is now `nodes`.
   * Duplicates and destroyed nodes are dropped.
   */
  setSelectedNodes(nodes: readonly Node[]): boolean {
    const next = [...new Set(nodes)].filter((n) => !untracked(() => n.isDestroyed()));
    const current = untracked(this.selection);
    if (next.length === current.length && next.every((n, i) => n === current[i])) return true;
    for (const veto of this.vetoes) {
      if (!veto(next, current)) return false;
    }
    this.setSelection(next);
    return true;
  }

  /** Adds a {@link SelectionVeto}. Returns a function that removes it. */
  addSelectionVeto(veto: SelectionVeto): () => void {
    this.vetoes.add(veto);
    return () => this.vetoes.delete(veto);
  }

  /**
   * Called by an explorer view when it gains the focus, so that Rename and Select All act in it.
   * Returns a function to call when the view goes away.
   */
  attachView(handle: ExplorerViewHandle): () => void {
    this.handles.update((list) => [...list.filter((h) => h !== handle), handle]);
    return () => {
      this.handles.update((list) => list.filter((h) => h !== handle));
    };
  }

  /** The explorer view that most recently had the focus. Reads signals. */
  activeView(): ExplorerViewHandle | null {
    return this.handles().at(-1) ?? null;
  }

  /** Reports a failed node operation in the status bar and the log. */
  reportError(what: string, error: unknown): void {
    this.logger.error(what, error);
    const reason = error instanceof Error ? error.message : String(error);
    this.status?.setText(`${what} ${reason}`);
  }

  private setSelection(nodes: readonly Node[]): void {
    this.selection.set(nodes);
    this.view?.activatedNodes.set(nodes);
  }
}

/**
 * A lookup over the manager's selected nodes and their lookups: the `ExplorerUtils.createLookup`
 * equivalent. Use it where the selection must reach a lookup other than the hosting view's.
 */
export function explorerLookup(manager: ExplorerManager): Lookup {
  return new SelectionLookup(manager.selectedNodes);
}

class SelectionLookup extends LookupBase {
  constructor(private readonly nodes: Signal<readonly Node[]>) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    const found = new Set<T>();
    for (const node of this.nodes()) {
      if (typeof key === 'function' && node instanceof key) found.add(node);
      for (const item of node.lookup.lookupAll(key)) found.add(item);
    }
    return [...found];
  }
}

/** The node a Paste or Refresh acts on: the single selected node, else the explored context. */
function targetOf(manager: ExplorerManager): Node | null {
  const selected = manager.selectedNodes();
  if (selected.length === 1) return selected[0] ?? null;
  return selected.length === 0 ? manager.exploredContext() : null;
}

function installExplorerActions(
  manager: ExplorerManager,
  map: ActionMap,
  clipboard: NodeClipboard,
): (() => void)[] {
  const selected = () => manager.selectedNodes();
  const all = (test: (node: Node) => boolean) => selected().length > 0 && selected().every(test);
  const guarded = (what: string, run: () => Promise<void>) => async () => {
    try {
      await run();
    } catch (error) {
      manager.reportError(what, error);
    }
  };
  return [
    map.set(CallbackKeys.delete, {
      enabled: () => all((n) => n.canDestroy()),
      perform: guarded('Delete failed.', async () => {
        const nodes = untracked(selected);
        if (!(await manager.confirmDeletion(nodes))) return;
        for (const node of nodes) await node.destroy();
        manager.setSelectedNodes([]);
      }),
    }),
    map.set(CallbackKeys.rename, {
      enabled: () => {
        const nodes = selected();
        return nodes.length === 1 && !!nodes[0]?.canRename() && manager.activeView() !== null;
      },
      perform: () => {
        const node = untracked(selected)[0];
        if (node) untracked(() => manager.activeView())?.rename(node);
      },
    }),
    map.set(CallbackKeys.copy, {
      enabled: () => all((n) => n.canCopy()),
      perform: () => {
        const nodes = untracked(selected);
        clipboard.copy(nodes);
        writeSystemClipboard(nodes);
      },
    }),
    map.set(CallbackKeys.cut, {
      enabled: () => all((n) => n.canCut()),
      perform: () => {
        const nodes = untracked(selected);
        clipboard.cut(nodes);
        writeSystemClipboard(nodes);
      },
    }),
    map.set(CallbackKeys.paste, {
      enabled: () => {
        const contents = clipboard.contents();
        const target = targetOf(manager);
        return contents !== null && (target?.canDrop(contents) ?? false);
      },
      perform: guarded('Paste failed.', async () => {
        const contents = untracked(clipboard.contents);
        const target = untracked(() => targetOf(manager));
        if (!contents || !target) return;
        await target.drop(contents);
        if (contents.operation === 'move') clipboard.clear();
      }),
    }),
    map.set(CallbackKeys.refresh, {
      enabled: () => {
        const target = targetOf(manager);
        return target !== null && !target.children.isLeaf;
      },
      perform: guarded('Refresh failed.', async () => {
        await untracked(() => targetOf(manager))?.refresh();
      }),
    }),
    map.set(CallbackKeys.selectAll, {
      enabled: () => manager.activeView() !== null,
      perform: () => {
        untracked(() => manager.activeView())?.selectAll();
      },
    }),
  ];
}

/** Puts the nodes' text on the system clipboard, where the browser allows it. */
function writeSystemClipboard(nodes: readonly Node[]): void {
  const text = nodes
    .map((n) => n.clipboardData()?.['text/plain'])
    .filter((t): t is string => t !== undefined)
    .join('\n');
  // The Clipboard API exists only in secure contexts.
  const api = (globalThis.navigator as Navigator | undefined)?.clipboard;
  if (text && api) api.writeText(text).catch(() => undefined);
}
