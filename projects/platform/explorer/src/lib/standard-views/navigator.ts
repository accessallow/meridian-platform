import { Type } from '@angular/core';
import { LayerDefinition, LayerEntry, MessageRef } from '@meridian/core';

/** The registry folder of Navigator panels. */
export const NAVIGATOR_PANELS_FOLDER = 'Navigator/Panels';

/**
 * A Navigator panel: a component shown in the Navigator view while the global context holds
 * objects of a capability (`contextType`), the `NavigatorPanel` equivalent.
 *
 * The component gets them as its `context` input:
 * `readonly context = input.required<readonly Customer[]>()`.
 */
export interface NavigatorPanelRegistration {
  readonly id: string;
  /** The name of the capability token (`capability('crm.Customer')`) the panel shows. */
  readonly contextType: string;
  readonly displayName: MessageRef;
  /** Lower positions are preferred when several panels apply. */
  readonly position?: number;
  readonly component: () => Promise<Type<unknown>> | Type<unknown>;
}

/** Registers Navigator panels, for a module's `layer`. */
export function navigatorPanels(...panels: readonly NavigatorPanelRegistration[]): LayerDefinition {
  const entries: LayerEntry[] = panels.map((panel) => ({
    id: panel.id,
    ...(panel.position !== undefined ? { position: panel.position } : {}),
    attrs: { contextType: panel.contextType, displayName: panel.displayName },
    instance: panel.component,
  }));
  return { [NAVIGATOR_PANELS_FOLDER]: entries };
}
