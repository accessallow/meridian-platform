import { inject, InjectionToken, Type } from '@angular/core';
import { defineAction, registerActions } from '@meridian/actions';
import {
  LayerDefinition,
  LayerEntry,
  mergeLayers,
  MessageRef,
  ResolvedEntry,
} from '@meridian/core';
import { ModeArea, ModeDefinition } from './layout/layout';

/**
 * How a view is persisted between sessions (TopComponent persistence types):
 * - `always`: its state is kept even after it is closed, and restored when it reopens.
 * - `onlyOpened`: it is restored only if it was open (the default).
 * - `never`: it is never restored.
 */
export type ViewPersistence = 'always' | 'onlyOpened' | 'never';

/** A view (TopComponent) registration. */
export interface ViewRegistration {
  /** Globally unique, e.g. `'crm.customersExplorer'`. */
  readonly id: string;
  /** Lazily loads the view component: `() => import('./explorer').then((m) => m.Explorer)`. */
  readonly component: () => Type<unknown> | Promise<Type<unknown>>;
  /** The mode it opens in, e.g. `'explorer'` or `'editor'`. */
  readonly mode: string;
  readonly displayName: MessageRef;
  readonly icon?: string;
  readonly tooltip?: MessageRef;
  /** Open it the first time the application starts (or its module is first enabled). */
  readonly openAtStartup?: boolean;
  /** Only one instance. Default `true`. Non-singleton views open one instance per key. */
  readonly singleton?: boolean;
  /** Default `'onlyOpened'`. */
  readonly persistence?: ViewPersistence;
  /** Whether the user can close it. Default `true`. */
  readonly closable?: boolean;
  /** Whether "Clone" may open a second instance. Default `false`. */
  readonly cloneable?: boolean;
  /** Menu folder of its "open" action, or `null` for none. Default `'Menu/Window'`. */
  readonly menuPath?: string | null;
  readonly menuPosition?: number;
  /** Key binding of its "open" action. */
  readonly keybinding?: string;
}

/** A registered view, read from its `Windows/Views` entry. */
export interface ViewDefinition {
  readonly id: string;
  readonly entry: ResolvedEntry;
  readonly mode: string;
  readonly displayName: MessageRef;
  readonly icon: string | null;
  readonly tooltip: MessageRef | null;
  readonly openAtStartup: boolean;
  readonly singleton: boolean;
  readonly persistence: ViewPersistence;
  readonly closable: boolean;
  readonly cloneable: boolean;
}

/** Opens views by id. The window manager provides it; open-view actions use it. */
export interface ViewOpener {
  open(viewId: string): Promise<unknown>;
}

/** The {@link ViewOpener}. A token, so registrations do not import the window manager. */
export const VIEW_OPENER = new InjectionToken<ViewOpener>('VIEW_OPENER');

/** The id of the action that opens a view. */
export function openViewActionId(viewId: string): string {
  return `window.${viewId}`;
}

/**
 * Turns view registrations into layer entries: the view in `Windows/Views` (its attributes are
 * plain data, the component loads lazily) and an action that opens it, placed in the Window menu.
 * The `registerView` of the specification, for several views at once.
 */
export function registerViews(...views: readonly ViewRegistration[]): LayerDefinition {
  return mergeLayers(...views.map(registerView));
}

/** {@link registerViews} for one view. */
export function registerView(view: ViewRegistration): LayerDefinition {
  const entry: LayerEntry = {
    id: view.id,
    attrs: {
      displayName: view.displayName,
      mode: view.mode,
      openAtStartup: view.openAtStartup ?? false,
      singleton: view.singleton ?? true,
      persistence: view.persistence ?? 'onlyOpened',
      closable: view.closable ?? true,
      cloneable: view.cloneable ?? false,
      ...(view.icon !== undefined ? { icon: view.icon } : {}),
      ...(view.tooltip !== undefined ? { tooltip: view.tooltip } : {}),
    },
    instance: view.component,
  };
  const menuPath = view.menuPath === undefined ? 'Menu/Window' : view.menuPath;
  const open = defineAction({
    id: openViewActionId(view.id),
    category: 'Window',
    displayName: view.displayName,
    ...(view.icon !== undefined ? { icon: view.icon } : {}),
    ...(view.keybinding !== undefined ? { keybinding: view.keybinding } : {}),
    references:
      menuPath === null
        ? []
        : [
            {
              path: menuPath,
              ...(view.menuPosition !== undefined ? { position: view.menuPosition } : {}),
            },
          ],
    perform: () =>
      inject(VIEW_OPENER)
        .open(view.id)
        .then(() => undefined),
  });
  return mergeLayers({ 'Windows/Views': [entry] }, registerActions(open));
}

/** Reads a view definition from its registry entry, or `null` if the entry is malformed. */
export function viewDefinition(entry: ResolvedEntry): ViewDefinition | null {
  const a = entry.attrs;
  if (typeof a['mode'] !== 'string' || !entry.hasInstance) return null;
  const persistence = a['persistence'];
  return {
    id: entry.id,
    entry,
    mode: a['mode'],
    displayName: (a['displayName'] as MessageRef | undefined) ?? entry.id,
    icon: typeof a['icon'] === 'string' ? a['icon'] : null,
    tooltip: (a['tooltip'] as MessageRef | undefined) ?? null,
    openAtStartup: a['openAtStartup'] === true,
    singleton: a['singleton'] !== false,
    persistence: persistence === 'always' || persistence === 'never' ? persistence : 'onlyOpened',
    closable: a['closable'] !== false,
    cloneable: a['cloneable'] === true,
  };
}

/** A mode registration for the `Windows/Modes` folder. */
export interface ModeRegistration {
  readonly id: string;
  readonly kind: 'editor' | 'view';
  readonly area: ModeArea;
  readonly displayName: MessageRef;
  /** Share of its area in the default layout. */
  readonly weight?: number;
  /** Order among the modes of the same area. */
  readonly position?: number;
}

/** A `Windows/Modes` entry. */
export function modeEntry(mode: ModeRegistration): LayerEntry {
  return {
    id: mode.id,
    ...(mode.position !== undefined ? { position: mode.position } : {}),
    attrs: {
      kind: mode.kind,
      area: mode.area,
      displayName: mode.displayName,
      ...(mode.weight !== undefined ? { weight: mode.weight } : {}),
    },
  };
}

/** Reads a mode definition from its registry entry. */
export function modeDefinition(entry: ResolvedEntry): ModeDefinition | null {
  const { kind, area, weight } = entry.attrs;
  if (
    (kind !== 'editor' && kind !== 'view') ||
    !['left', 'right', 'top', 'bottom', 'center'].includes(area as string)
  ) {
    return null;
  }
  return {
    id: entry.id,
    kind,
    area: area as ModeArea,
    ...(typeof weight === 'number' ? { weight } : {}),
  };
}
