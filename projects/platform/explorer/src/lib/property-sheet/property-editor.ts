import { computed, inject, Injectable, Signal, signal, Type, untracked } from '@angular/core';
import { ContributionRegistry, LayerDefinition, LayerEntry } from '@meridian/core';
import { Property } from '@meridian/nodes';

/** The registry folder of property editors. Each entry's id is a property type. */
export const PROPERTY_EDITORS_FOLDER = 'PropertyEditors';

/**
 * What a property editor component gets as its `context` input: one property of the selected
 * nodes (several, when more than one node is selected), and how to change it.
 *
 * @example
 * ‍@Component({ template: `<input [id]="context().inputId" …>` })
 * export class SliderEditor {
 *   readonly context = input.required<PropertyEditorContext<number>>();
 * }
 */
export interface PropertyEditorContext<T = unknown> {
  /** The property of the first selected node; it describes all of them. */
  readonly property: Property<T>;
  /** The property of each selected node. */
  readonly properties: readonly Property<T>[];
  /** The shared value, or `undefined` when the nodes' values differ. */
  readonly value: Signal<T | undefined>;
  /** Whether the nodes' values differ. Show it, for example with an empty field. */
  readonly mixed: Signal<boolean>;
  /** Whether any of the properties is read-only. */
  readonly readOnly: Signal<boolean>;
  /** The formatted display name. */
  readonly label: Signal<string>;
  /** The id the editor's control must have, for its label. */
  readonly inputId: string;
  /** The id of the description area, for `aria-describedby`. */
  readonly descriptionId: string;
  /** The current error message, or `null`. */
  readonly error: Signal<string | null>;
  /** Sets the value on every property. Resolves to whether it worked; a failure is shown. */
  commit(value: T): Promise<boolean>;
  /** Shows (or, with `null`, clears) an error for an entry the editor rejected itself. */
  invalid(message: string | null): void;
}

/** What a property editor loader returns: the editor component class. */
export type PropertyEditorLoader = () => Promise<Type<unknown>> | Type<unknown>;

/**
 * Registers property editors by type, for a module's `layer`:
 * `propertyEditors({ rating: () => import('./rating-editor').then((m) => m.RatingEditor) })`.
 * A module that depends on `meridian.explorer` replaces a built-in editor by registering the
 * same type, because the later contributor's instance wins.
 */
export function propertyEditors(
  editors: Readonly<Record<string, PropertyEditorLoader>>,
): LayerDefinition {
  const entries: LayerEntry[] = Object.entries(editors).map(([type, load]) => ({
    id: type,
    instance: load,
  }));
  return { [PROPERTY_EDITORS_FOLDER]: entries };
}

/**
 * Finds the editor component for a property type in the `PropertyEditors` folder, loading its
 * code on first use. Types without an editor use the `string` editor.
 */
@Injectable({ providedIn: 'root' })
export class PropertyEditorRegistry {
  private readonly registry = inject(ContributionRegistry);
  private readonly loads = signal(0);
  private readonly cache = new Map<string, Signal<Type<unknown> | null>>();

  /** The editor of `type`, or `null` while it loads (or if there is none). */
  editor(type: string): Signal<Type<unknown> | null> {
    let editor = this.cache.get(type);
    if (!editor) {
      editor = computed(() => this.resolve(type));
      this.cache.set(type, editor);
    }
    return editor;
  }

  private resolve(type: string): Type<unknown> | null {
    this.loads();
    const entries = this.registry.folder(PROPERTY_EDITORS_FOLDER).entries();
    const entry =
      entries.find((e) => e.id === type && e.hasInstance) ??
      entries.find((e) => e.id === 'string' && e.hasInstance);
    if (!entry) return null;
    const loaded = entry.loadedInstance();
    if (loaded !== undefined)
      return typeof loaded === 'function' ? (loaded as Type<unknown>) : null;
    untracked(() => entry.instance()).then(
      () => {
        this.loads.update((n) => n + 1);
      },
      () => undefined,
    );
    return null;
  }
}
