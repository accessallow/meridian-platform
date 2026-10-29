import { Signal, Type, WritableSignal } from '@angular/core';
import { LayerDefinition, LayerEntry, MessageRef, registryPath } from '@meridian/core';
import type { DataObject } from './data-object';
import type { UndoRedoManager } from './undo-redo';

/** A MultiView element: one switchable editor of a file type, such as Source or Form. */
export interface MultiViewElementRegistration {
  /** Unique within the MIME type. */
  readonly id: string;
  /** The MIME type it edits. Elements of the more general types of a MIME chain apply too. */
  readonly mimeType: string;
  readonly displayName: MessageRef;
  readonly icon?: string;
  /** Order of the element buttons. */
  readonly position?: number;
  /** Loads the element component, which injects {@link MultiViewElementContext}. */
  readonly component: () => Type<unknown> | Promise<Type<unknown>>;
}

/** The registry folder of the MultiView elements of `mimeType`. */
export function multiViewFolder(mimeType: string): string {
  return registryPath('Editors', mimeType, 'MultiView');
}

/**
 * Registers MultiView elements in `Editors/<mime>/MultiView`. A module can add an element to a
 * type another module owns.
 *
 * @example
 * layer: registerMultiViewElements({
 *   id: 'form', mimeType: 'text/x-customer+json', displayName: 'Form', position: 100,
 *   component: () => import('./customer-form').then((m) => m.CustomerForm),
 * })
 */
export function registerMultiViewElements(
  ...elements: readonly MultiViewElementRegistration[]
): LayerDefinition {
  const layer: Record<string, LayerEntry[]> = {};
  for (const element of elements) {
    (layer[multiViewFolder(element.mimeType)] ??= []).push({
      id: element.id,
      ...(element.position !== undefined ? { position: element.position } : {}),
      attrs: {
        displayName: element.displayName,
        ...(element.icon !== undefined ? { icon: element.icon } : {}),
      },
      instance: element.component,
    });
  }
  return layer;
}

/** A button on a MultiView element's toolbar. */
export interface ElementToolbarItem {
  readonly id: string;
  readonly label: MessageRef;
  readonly icon: string;
  run(): void | Promise<void>;
  /** Reads signals. Default: enabled. */
  readonly enabled?: () => boolean;
  /** For toggle buttons. Reads signals. */
  readonly pressed?: () => boolean;
}

/**
 * What a MultiView element component can `inject()`: the shared DataObject, its own undo and
 * redo, and its toolbar.
 */
export abstract class MultiViewElementContext {
  /** The element's registration id. */
  abstract readonly elementId: string;
  /** The file's DataObject, shared by all elements of the editor. */
  abstract readonly dataObject: DataObject;
  /** The element's own undo and redo; the editor's Undo and Redo use it while it is shown. */
  abstract readonly undoRedo: UndoRedoManager;
  /** The element's toolbar buttons, shown while it is selected. */
  abstract readonly toolbar: WritableSignal<readonly ElementToolbarItem[]>;
  /** Whether the element is the selected one. */
  abstract readonly selected: Signal<boolean>;
}
