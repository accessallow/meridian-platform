import { Type } from '@angular/core';
import { LayerDefinition, LayerEntry, MessageRef, registryPath } from '@meridian/core';

/** The folder of options categories; each category's panels are in `Options/<category>`. */
export const OPTIONS_FOLDER = 'Options';

/**
 * The controller an options panel component implements: the `OptionsPanelController`
 * equivalent. The Options dialog calls `load()` when it shows the panel for the first time, and
 * at the end either `apply()` (OK, Apply) or `cancel()` (Cancel) on every panel it showed.
 * Panels keep edits in their own signals until `apply()`.
 */
export interface OptionsPanel {
  /** Reads the current settings into the panel. */
  load(): void | Promise<void>;
  /** Whether the panel holds edits. Reads signals. */
  isChanged(): boolean;
  /** Whether the edits can be applied. Reads signals. */
  isValid(): boolean;
  /** Applies the edits. */
  apply(): void | Promise<void>;
  /** Throws the edits away. */
  cancel(): void;
}

/** Whether `value` implements {@link OptionsPanel}. */
export function isOptionsPanel(value: unknown): value is OptionsPanel {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<OptionsPanel>;
  return (
    typeof v.load === 'function' &&
    typeof v.isChanged === 'function' &&
    typeof v.isValid === 'function' &&
    typeof v.apply === 'function' &&
    typeof v.cancel === 'function'
  );
}

/** A top-level category of the Options dialog. */
export interface OptionsCategoryRegistration {
  readonly id: string;
  readonly displayName: MessageRef;
  readonly icon?: string;
  readonly position?: number;
  /** Words that find the category in the dialog's search and in Quick Search. */
  readonly keywords?: readonly string[];
}

/** A panel (a sub-tab) of an options category. */
export interface OptionsPanelRegistration {
  readonly id: string;
  /** The id of its category. */
  readonly category: string;
  readonly displayName: MessageRef;
  readonly position?: number;
  /** Words that find the panel in the dialog's search and in Quick Search. */
  readonly keywords?: readonly string[];
  /** Loads the panel component, which implements {@link OptionsPanel}. */
  readonly component: () => Type<unknown> | Promise<Type<unknown>>;
}

/** Registers Options categories in the `Options` folder. */
export function registerOptionsCategories(
  ...categories: readonly OptionsCategoryRegistration[]
): LayerDefinition {
  return {
    [OPTIONS_FOLDER]: categories.map((c) => ({
      id: c.id,
      ...(c.position !== undefined ? { position: c.position } : {}),
      attrs: {
        displayName: c.displayName,
        keywords: c.keywords ?? [],
        ...(c.icon !== undefined ? { icon: c.icon } : {}),
      },
    })),
  };
}

/**
 * Registers Options panels in `Options/<category>`. Another module's category can receive
 * panels, and a panel registered with an existing id replaces it.
 *
 * @example
 * layer: registerOptionsPanels({ id: 'reports', category: 'crm', displayName: 'Reports',
 *   keywords: ['chart', 'currency'], component: () => import('./reports-options').then((m) => m.ReportsOptions) })
 */
export function registerOptionsPanels(
  ...panels: readonly OptionsPanelRegistration[]
): LayerDefinition {
  const layer: Record<string, LayerEntry[]> = {};
  for (const panel of panels) {
    (layer[registryPath(OPTIONS_FOLDER, panel.category)] ??= []).push({
      id: panel.id,
      ...(panel.position !== undefined ? { position: panel.position } : {}),
      attrs: { displayName: panel.displayName, keywords: panel.keywords ?? [] },
      instance: panel.component,
    });
  }
  return layer;
}
