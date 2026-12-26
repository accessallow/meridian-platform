import { computed, isSignal, Signal, Type, untracked } from '@angular/core';
import { MessageRef } from '@meridian/core';

/**
 * The built-in property types. Each has an editor in the property sheet. Modules register editors
 * for their own types under `PropertyEditors/<type>`.
 */
export type BuiltinPropertyType = 'string' | 'number' | 'boolean' | 'enum' | 'date' | 'color';

/** One choice of an `enum` property. */
export interface PropertyOption<T = unknown> {
  readonly value: T;
  readonly label: MessageRef;
}

/**
 * A property of a node, shown by the property sheet and the outline view: the `Node.Property`
 * equivalent.
 */
export interface Property<T = unknown> {
  /** Unique within the node. Properties with the same id on several nodes are edited together. */
  readonly id: string;
  readonly displayName: MessageRef;
  /** Shown in the property sheet's description area. */
  readonly description: MessageRef | null;
  /** The editor type: a {@link BuiltinPropertyType} or a module's own type. */
  readonly type: BuiltinPropertyType | (string & {});
  /** The current value. */
  readonly value: Signal<T>;
  /** Whether the value can be changed now. */
  readonly readOnly: Signal<boolean>;
  /** Hidden properties are not shown in the property sheet. */
  readonly hidden: boolean;
  /** The choices of an `enum` property. */
  readonly options: readonly PropertyOption<T>[];
  /** Editor hints, such as `min`, `max`, `step` or `placeholder`. */
  readonly attrs: Readonly<Record<string, unknown>>;
  /** A component for the custom editor dialog (the "…" button). */
  readonly customEditor: (() => Promise<Type<unknown>> | Type<unknown>) | null;
  /** Sets the value. Throws (or rejects) with a message for the user when the value is invalid. */
  setValue(value: T): void | Promise<void>;
  /** The value as text, for read-only display and the outline view. */
  format(value: T): string;
}

/** A group of properties: a category in the property sheet. */
export interface PropertySet {
  readonly id: string;
  readonly displayName: MessageRef;
  readonly description?: MessageRef;
  readonly properties: readonly Property[];
}

/** What {@link property} takes. */
export interface PropertyDefinition<T> {
  readonly id: string;
  /** Defaults to the id. */
  readonly displayName?: MessageRef;
  readonly description?: MessageRef;
  /** Defaults from the value: `'number'`, `'boolean'`, `'date'` or `'string'`. */
  readonly type?: BuiltinPropertyType | (string & {});
  /** The value, as a signal or a function that reads signals. */
  readonly value: Signal<T> | (() => T);
  /** Sets the value. Without it the property is read-only. */
  readonly set?: (value: T) => void | Promise<void>;
  /** Read-only even with `set`. A function reads signals. */
  readonly readOnly?: boolean | (() => boolean);
  readonly hidden?: boolean;
  readonly options?: readonly PropertyOption<T>[];
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly customEditor?: () => Promise<Type<unknown>> | Type<unknown>;
  readonly format?: (value: T) => string;
}

/**
 * Creates a {@link Property}.
 *
 * @example
 * property({ id: 'city', displayName: 'City', value: () => customer().city,
 *            set: (city) => customer.update((c) => ({ ...c, city })) })
 */
export function property<T>(definition: PropertyDefinition<T>): Property<T> {
  const value = isSignal(definition.value) ? definition.value : computed(definition.value);
  const flag = definition.readOnly ?? false;
  const set = definition.set;
  const options = definition.options ?? [];
  return {
    id: definition.id,
    displayName: definition.displayName ?? definition.id,
    description: definition.description ?? null,
    type: definition.type ?? inferType(value, options),
    value,
    readOnly: computed(() => !set || (typeof flag === 'function' ? flag() : flag)),
    hidden: definition.hidden ?? false,
    options,
    attrs: definition.attrs ?? {},
    customEditor: definition.customEditor ?? null,
    setValue: (next: T) => {
      if (!set) throw new Error(`The property "${definition.id}" is read-only.`);
      return set(next);
    },
    format: definition.format ?? ((v: T) => formatValue(v, options)),
  };
}

/** Creates a {@link PropertySet}. */
export function propertySet(
  id: string,
  displayName: MessageRef,
  properties: readonly Property[],
  description?: MessageRef,
): PropertySet {
  return { id, displayName, properties, ...(description !== undefined ? { description } : {}) };
}

/** The default text of a value: an option's label (if it is plain text), a date, or `String`. */
export function formatValue(value: unknown, options: readonly PropertyOption[] = []): string {
  const option = options.find((o) => o.value === value);
  if (option) return typeof option.label === 'string' ? option.label : formatValue(value);
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : isoDate(value);
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return value.toString();
  }
  return '';
}

/** `YYYY-MM-DD` in local time. */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function inferType(value: Signal<unknown>, options: readonly PropertyOption[]): string {
  if (options.length > 0) return 'enum';
  // Whoever builds a node must not depend on the values that its properties happen to have.
  const current = untracked(value);
  if (typeof current === 'number') return 'number';
  if (typeof current === 'boolean') return 'boolean';
  if (current instanceof Date) return 'date';
  return 'string';
}

/** Finds the property `id` in a list of property sets. */
export function findProperty(sets: readonly PropertySet[], id: string): Property | null {
  for (const set of sets) {
    const found = set.properties.find((p) => p.id === id);
    if (found) return found;
  }
  return null;
}
