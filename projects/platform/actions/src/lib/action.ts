import { Injector, Type } from '@angular/core';
import {
  LayerDefinition,
  LayerEntry,
  Logger,
  Lookup,
  LookupKey,
  MessageRef,
  registryPath,
} from '@meridian/core';

/**
 * How many context objects a context-aware action needs: exactly one, one or more, or any number
 * including none.
 */
export type Cardinality = 'one' | 'many' | 'any';

/** What a context-aware action acts on: objects of `key` in the global context (the selection). */
export interface ActionContext<T> {
  readonly key: LookupKey<T>;
  /** Default `'one'`. */
  readonly cardinality?: Cardinality;
}

/** What an action's `perform` gets besides its context. */
export interface ActionEnvironment {
  /** The injector of the module that contributed the action. `perform` also runs in it. */
  readonly injector: Injector;
  /** The global context the action was enabled by. */
  readonly context: Lookup;
  /** A logger named after the action. */
  readonly logger: Logger;
}

/** A place an action appears: a menu or toolbar folder, at a position. */
export interface ActionReference {
  readonly path: string;
  readonly position?: number;
}

/** Lazily provides a component that presents an action itself. */
export type PresenterLoader = () => Type<unknown> | Promise<Type<unknown>>;

interface ActionBase {
  /** Globally unique, e.g. `'crm.customer.delete'`. */
  readonly id: string;
  /** Registry category: the action lives at `Actions/<category>/<id>`. */
  readonly category: string;
  /** Label. `&` marks the mnemonic: `'&Delete'`. */
  readonly displayName: MessageRef;
  /** Longer description for tooltips and the command palette. */
  readonly description?: MessageRef;
  /** Icon name from the `Icons` registry folder. */
  readonly icon?: string;
  /** Extra words Quick Search matches. */
  readonly keywords?: readonly string[];
  /** Default key bindings, e.g. `'Ctrl+S'` or `['Ctrl+Y', 'Ctrl+Shift+Z']`. Chords: `'Ctrl+K Ctrl+S'`. */
  readonly keybinding?: string | readonly string[];
  /** Menus and toolbars the action appears in (`@ActionReference`). */
  readonly references?: readonly ActionReference[];
  /**
   * A custom toolbar presenter component (for example a dropdown with live content). It gets the
   * menu item as its `item` input; mark its focusable elements with `data-mp-toolbar-item` so
   * arrow keys reach them. Menus use {@link ContextAction.menuItems} instead.
   */
  readonly presenters?: { readonly toolbar?: PresenterLoader };
}

/**
 * An action that runs its own code. With a `context` it is context-aware: enabled only while the
 * global context holds matching objects in the required number, and given them when performed.
 *
 * Keep `perform` light; import heavy code inside it so it loads on first use:
 * `perform: async (customers) => (await import('./export')).exportCsv(customers)`.
 */
export interface ContextAction<T = unknown> extends ActionBase {
  readonly kind: 'context';
  readonly context?: ActionContext<T>;
  perform(context: readonly T[], env: ActionEnvironment): void | Promise<void>;
  /** Further narrows enablement. Reads signals to stay live. */
  enabledWhen?(context: readonly T[]): boolean;
  /** Makes the action a toggle. Reads signals to stay live. */
  checked?(context: readonly T[]): boolean;
  /**
   * Makes the action a dynamic submenu in menus (NetBeans `DynamicMenuContent`): it shows these
   * items instead of performing. Reads signals to stay live.
   */
  menuItems?(context: readonly T[]): readonly DynamicMenuItem[];
}

/** An item of a dynamic submenu. */
export interface DynamicMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  /** Set for a checkbox item. */
  readonly checked?: boolean;
  readonly disabled?: boolean;
  /** Draw a separator before this item. */
  readonly separatorBefore?: boolean;
  run(): void | Promise<void>;
}

/**
 * A global action whose behaviour belongs to whichever view is active (Copy, Delete, Save…).
 * The active view's {@link ActionMap} handles `key`; without a handler the action is disabled.
 */
export interface CallbackAction extends ActionBase {
  readonly kind: 'callback';
  /** The {@link ActionMap} key, e.g. `'delete'`. */
  readonly key: string;
}

/** Any action. */
export type ActionDefinition = ContextAction | CallbackAction;

/** The `instanceOf` name of action registry entries. */
export const ACTION_INSTANCE_OF = 'meridian.Action';

const ACTION_ID = /^[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)*$/;

function check(id: string, category: string): void {
  if (!ACTION_ID.test(id)) throw new Error(`Invalid action id "${id}". Use dot-separated names.`);
  if (!registryPath(category) || category.includes('/')) {
    throw new Error(`Action "${id}" needs a single-segment category, not "${category}".`);
  }
}

/** Declares a context-aware or always-enabled action. */
export function defineAction<T = unknown>(
  definition: Omit<ContextAction<T>, 'kind'>,
): ContextAction<T> {
  check(definition.id, definition.category);
  return { ...definition, kind: 'context' };
}

/** Declares a callback action, delegated to the active view's {@link ActionMap}. */
export function defineCallbackAction(definition: Omit<CallbackAction, 'kind'>): CallbackAction {
  check(definition.id, definition.category);
  return { ...definition, kind: 'callback' };
}

/** Whether `value` is an action definition. */
export function isActionDefinition(value: unknown): value is ActionDefinition {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<ActionDefinition>;
  return typeof v.id === 'string' && (v.kind === 'context' || v.kind === 'callback');
}

/** The registry path of an action: `Actions/<category>/<id>`. */
export function actionPath(action: Pick<ActionDefinition, 'id' | 'category'>): string {
  return `Actions/${action.category}/${action.id}`;
}

/**
 * Turns actions into layer entries: each action in `Actions/<category>`, a link in every
 * referenced menu or toolbar, and its default key bindings in `Shortcuts`. Attributes are plain
 * data, so menus render labels and icons from them.
 */
export function registerActions(...actions: readonly ActionDefinition[]): LayerDefinition {
  const layer: Record<string, LayerEntry[]> = {};
  const add = (folder: string, entry: LayerEntry) =>
    (layer[registryPath(folder)] ??= []).push(entry);
  for (const action of actions) {
    add(`Actions/${action.category}`, {
      id: action.id,
      attrs: {
        instanceOf: ACTION_INSTANCE_OF,
        kind: action.kind,
        displayName: action.displayName,
        ...(action.description !== undefined ? { description: action.description } : {}),
        ...(action.icon !== undefined ? { icon: action.icon } : {}),
      },
      instance: () => action,
    });
    for (const reference of action.references ?? []) {
      add(reference.path, {
        id: action.id,
        ref: actionPath(action),
        ...(reference.position !== undefined ? { position: reference.position } : {}),
      });
    }
    const keybindings =
      typeof action.keybinding === 'string' ? [action.keybinding] : (action.keybinding ?? []);
    keybindings.forEach((keys, i) => {
      add('Shortcuts', {
        id: i === 0 ? action.id : `${action.id}#${String(i + 1)}`,
        attrs: { keys, action: action.id },
      });
    });
  }
  return layer;
}

/** A separator entry for a menu or toolbar folder. */
export function separator(position: number, id = `separator-${String(position)}`): LayerEntry {
  return { id, position, attrs: { separator: true } };
}

/**
 * A submenu entry (in a menu folder) or a toolbar entry (in `Toolbars`). Its items live in the
 * folder of the same name below.
 */
export function submenu(
  id: string,
  displayName: MessageRef,
  position?: number,
  icon?: string,
): LayerEntry {
  return {
    id,
    ...(position !== undefined ? { position } : {}),
    attrs: { submenu: true, displayName, ...(icon !== undefined ? { icon } : {}) },
  };
}
