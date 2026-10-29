import { computed, inject, Injectable, runInInjectionContext, Signal } from '@angular/core';
import {
  ContributionRegistry,
  GlobalContext,
  I18nService,
  MessageRef,
  ResolvedEntry,
} from '@meridian/core';
import { ActionDefinition, DynamicMenuItem, PresenterLoader } from '../action';
import { ActionService, ActionState } from '../action-service';

/** An action, rendered as a menu item or toolbar button. */
export interface ActionMenuItem {
  readonly kind: 'action';
  readonly id: string;
  readonly action: ActionDefinition;
  readonly state: ActionState;
  /** The label of this placement (a link may override the action's label). */
  readonly label: Signal<string>;
  readonly icon: string | null;
}

export interface SeparatorMenuItem {
  readonly kind: 'separator';
  readonly id: string;
}

/** A submenu (or toolbar dropdown): a registry folder, or a dynamic action's items. */
export interface SubmenuMenuItem {
  readonly kind: 'submenu';
  readonly id: string;
  readonly label: Signal<string>;
  readonly icon: string | null;
  readonly folder: string | null;
  readonly items: Signal<readonly MenuItem[]> | null;
}

/** An action with a custom toolbar presenter component. */
export interface PresenterMenuItem {
  readonly kind: 'presenter';
  readonly id: string;
  readonly action: ActionDefinition;
  readonly state: ActionState;
  readonly load: PresenterLoader;
}

/** A programmatic item, for menus built in code (context menus, dynamic submenus). */
export interface CommandMenuItem {
  readonly kind: 'command';
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  /** Set for a checkbox item. */
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly shortcut?: string;
  run(): void | Promise<void>;
}

/** Anything a menu or toolbar shows. */
export type MenuItem =
  ActionMenuItem | SeparatorMenuItem | SubmenuMenuItem | PresenterMenuItem | CommandMenuItem;

/** Where items are shown; toolbars use custom presenters, menus use dynamic submenus. */
export type MenuSurface = 'menu' | 'toolbar';

/**
 * Builds live menu and toolbar items from registry folders: action links become action items,
 * `separator` entries separators, and entries with a subfolder (or `submenu: true`) submenus.
 * Leading, trailing and doubled separators are dropped.
 */
@Injectable()
export class MenuModel {
  private readonly registry = inject(ContributionRegistry);
  private readonly actions = inject(ActionService);
  private readonly globalContext = inject(GlobalContext);
  private readonly i18n = inject(I18nService);
  private readonly cache = new Map<string, Signal<readonly MenuItem[]>>();

  /** The items of `folder`. */
  items(folder: string, surface: MenuSurface = 'menu'): Signal<readonly MenuItem[]> {
    const key = `${surface}|${folder}`;
    let items = this.cache.get(key);
    if (!items) {
      items = computed(() => this.build(folder, surface));
      this.cache.set(key, items);
    }
    return items;
  }

  private build(folder: string, surface: MenuSurface): readonly MenuItem[] {
    const contents = this.registry.folder(folder);
    const subfolders = new Set(contents.subfolders());
    const items = contents
      .entries()
      .flatMap((entry) => this.toItem(entry, folder, subfolders, surface));
    return withoutStraySeparators(items);
  }

  private toItem(
    entry: ResolvedEntry,
    folder: string,
    subfolders: ReadonlySet<string>,
    surface: MenuSurface,
  ): MenuItem[] {
    const id = entry.path;
    const icon = typeof entry.attrs['icon'] === 'string' ? entry.attrs['icon'] : null;
    if (entry.attrs['separator'] === true) return [{ kind: 'separator', id }];
    if (subfolders.has(entry.id) || entry.attrs['submenu'] === true) {
      const path = `${folder}/${entry.id}`;
      // An empty submenu (e.g. a Tools menu no module has filled yet) is not shown.
      if (this.items(path, surface)().length === 0) return [];
      return [
        {
          kind: 'submenu',
          id,
          icon,
          label: this.label(entry, entry.id),
          folder: path,
          items: null,
        },
      ];
    }
    const action = this.actions.definitionOf(entry);
    if (!action) return [];
    const state = this.actions.state(action);
    if (surface === 'toolbar' && action.presenters?.toolbar) {
      return [{ kind: 'presenter', id, action, state, load: action.presenters.toolbar }];
    }
    if (surface === 'menu' && action.kind === 'context' && action.menuItems) {
      const dynamic = action;
      const injector = this.actions.injectorFor(dynamic);
      const items = computed(() => {
        const context = dynamic.context
          ? this.globalContext.lookup.lookupAll(dynamic.context.key)
          : [];
        return toMenuItems(
          runInInjectionContext(injector, () => dynamic.menuItems?.(context) ?? []),
        );
      });
      return [
        {
          kind: 'submenu',
          id,
          icon,
          label: this.label(entry, action.displayName),
          folder: null,
          items,
        },
      ];
    }
    return [
      { kind: 'action', id, action, state, icon, label: this.label(entry, action.displayName) },
    ];
  }

  private label(entry: ResolvedEntry, fallback: MessageRef): Signal<string> {
    return this.i18n.text((entry.attrs['displayName'] as MessageRef | undefined) ?? fallback);
  }
}

/** Converts dynamic menu items (e.g. from `ContextAction.menuItems`) into menu items. */
export function toMenuItems(items: readonly DynamicMenuItem[]): MenuItem[] {
  return items.flatMap((item): MenuItem[] => {
    const command: CommandMenuItem = {
      kind: 'command',
      id: item.id,
      label: item.label,
      run: () => item.run(),
      ...(item.icon !== undefined ? { icon: item.icon } : {}),
      ...(item.checked !== undefined ? { checked: item.checked } : {}),
      ...(item.disabled !== undefined ? { disabled: item.disabled } : {}),
    };
    return item.separatorBefore
      ? [{ kind: 'separator', id: `${item.id}-separator` }, command]
      : [command];
  });
}

/** Drops leading, trailing and consecutive separators. */
export function withoutStraySeparators(items: readonly MenuItem[]): MenuItem[] {
  const result: MenuItem[] = [];
  for (const item of items) {
    if (
      item.kind === 'separator' &&
      (result.length === 0 || result[result.length - 1]?.kind === 'separator')
    )
      continue;
    result.push(item);
  }
  while (result[result.length - 1]?.kind === 'separator') result.pop();
  return result;
}
