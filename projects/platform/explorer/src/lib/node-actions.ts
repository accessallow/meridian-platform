import { inject, Injectable, untracked } from '@angular/core';
import {
  ActionDefinition,
  ActionService,
  isActionDefinition,
  MenuItem,
  MenuModel,
  withoutStraySeparators,
} from '@meridian/actions';
import { ActionRef, Node } from '@meridian/nodes';

/** Turns node actions ({@link Node.actions}) into menu items and runs preferred actions. */
@Injectable({ providedIn: 'root' })
export class NodeActions {
  private readonly actions = inject(ActionService);
  private readonly menus = inject(MenuModel);

  /**
   * The context menu for `nodes`: the actions all of them offer, in the first node's order.
   * Actions run against the global context, so call this once the selection is in it.
   */
  menuItems(nodes: readonly Node[]): MenuItem[] {
    return untracked(() => {
      const [first, ...rest] = nodes.map((n) => n.actions(true));
      if (!first) return [];
      const shared = first.filter((ref) =>
        rest.every((refs) => refs.some((other) => refKey(other) === refKey(ref))),
      );
      return withoutStraySeparators(shared.flatMap((ref, i) => this.toItems(ref, i)));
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
