import { inject, Injectable, untracked } from '@angular/core';
import {
  ActionDefinition,
  ActionService,
  CallbackKeys,
  isActionDefinition,
  MenuItem,
  MenuModel,
  withoutStraySeparators,
} from '@meridian/actions';
import { ActionRef, Node } from '@meridian/nodes';
import { openViewActionId } from '@meridian/windows';

/** Whether a standard action applies to the selected nodes; `enabled` is the action's state. */
type Applies = (nodes: readonly Node[], enabled: () => boolean) => boolean;

const every =
  (test: (node: Node) => boolean): Applies =>
  (nodes) =>
    nodes.every(test);
const single =
  (test: (node: Node) => boolean): Applies =>
  (nodes) =>
    nodes.length === 1 && nodes.every(test);

/**
 * The actions every node menu ends with, in groups, when they apply to the selection: the
 * clipboard, Delete and Rename, Refresh, and Properties. Paste shows while the clipboard holds
 * nodes the target accepts.
 */
const STANDARD_ACTIONS: readonly (readonly [string, Applies])[][] = [
  [
    [`meridian.${CallbackKeys.cut}`, every((n) => n.canCut())],
    [`meridian.${CallbackKeys.copy}`, every((n) => n.canCopy())],
    [`meridian.${CallbackKeys.paste}`, (nodes, enabled) => nodes.length === 1 && enabled()],
  ],
  [
    [`meridian.${CallbackKeys.delete}`, every((n) => n.canDestroy())],
    [`meridian.${CallbackKeys.rename}`, single((n) => n.canRename())],
  ],
  [[`meridian.${CallbackKeys.refresh}`, single((n) => !n.children.isLeaf)]],
  [
    [
      openViewActionId('meridian.properties'),
      (nodes) => nodes.some((n) => n.propertySets().length > 0),
    ],
  ],
];

/** Turns node actions ({@link Node.actions}) into menu items and runs preferred actions. */
@Injectable({ providedIn: 'root' })
export class NodeActions {
  private readonly actions = inject(ActionService);
  private readonly menus = inject(MenuModel);

  /**
   * The context menu for `nodes`: the actions all of them offer, in the first node's order,
   * then the standard actions that apply to them (see `STANDARD_ACTIONS`). An action shows
   * once, where it first appears. Actions run against the global context, so call this once
   * the selection is in it.
   */
  menuItems(nodes: readonly Node[]): MenuItem[] {
    return untracked(() => {
      const [first, ...rest] = nodes.map((n) => n.actions(true));
      if (!first) return [];
      const shared = first.filter((ref) =>
        rest.every((refs) => refs.some((other) => refKey(other) === refKey(ref))),
      );
      const standard = STANDARD_ACTIONS.flatMap((group) => [
        null,
        ...group
          .filter(([id, applies]) => applies(nodes, () => this.enabled(id)))
          .map(([id]) => id),
      ]);
      const seen = new Set<string>();
      const items = [...shared, ...standard]
        .flatMap((ref, i) => this.toItems(ref, i))
        .filter((item) => {
          if (item.kind !== 'action' && item.kind !== 'presenter') return true;
          if (seen.has(item.action.id)) return false;
          seen.add(item.action.id);
          return true;
        });
      return withoutStraySeparators(items);
    });
  }

  /**
   * Runs the preferred action of `node`. Resolves to whether one ran (it may be disabled, or
   * missing).
   */
  async performPreferred(node: Node): Promise<boolean> {
    const ref = node.preferredAction();
    if (typeof ref === 'string' || isActionDefinition(ref)) return this.actions.perform(ref);
    return false;
  }

  private enabled(id: string): boolean {
    const found = this.actions.find(id);
    return !!found && this.actions.state(found.action).enabled();
  }

  private toItems(ref: ActionRef, index: number): MenuItem[] {
    if (ref === null) return [{ kind: 'separator', id: `separator-${String(index)}` }];
    if (typeof ref === 'string') {
      const found = this.actions.find(ref);
      return found ? [this.item(found.action)] : [];
    }
    if (isActionDefinition(ref)) return [this.item(ref)];
    return [...this.menus.items(ref.folder)()];
  }

  private item(action: ActionDefinition): MenuItem {
    const state = this.actions.state(action);
    return {
      kind: 'action',
      id: action.id,
      action,
      state,
      label: state.displayName,
      icon: action.icon ?? null,
    };
  }
}

function refKey(ref: ActionRef): string {
  if (ref === null) return '|separator';
  if (typeof ref === 'string') return ref;
  if (isActionDefinition(ref)) return ref.id;
  return `|folder:${ref.folder}`;
}
