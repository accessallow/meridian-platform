import { computed, isSignal, linkedSignal, signal, untracked, WritableSignal } from '@angular/core';
import {
  CapabilityToken,
  isCapabilityToken,
  LookupBase,
  LookupKey,
  MessageRef,
  ProxyLookup,
} from '@meridian/core';
import { Node, NodeOptions } from './node';
import { formatValue, property, PropertyOption, PropertySet } from './property';

/** One property of a {@link BeanSchema}: a key of the bean, with how to show and edit it. */
export interface BeanProperty<T, K extends keyof T = keyof T> {
  readonly key: K;
  /** Defaults to the key. */
  readonly displayName?: MessageRef;
  readonly description?: MessageRef;
  /** The editor type. Defaults from the value. */
  readonly type?: string;
  /** The id of the category (a {@link BeanCategory}) it is shown in. Defaults to `'properties'`. */
  readonly category?: string;
  readonly readOnly?: boolean;
  readonly hidden?: boolean;
  readonly options?: readonly PropertyOption<T[K]>[];
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly format?: (value: T[K]) => string;
  /** Checks a new value. Throw with a message for the user to reject it. */
  readonly validate?: (value: T[K], bean: T) => void;
}

/** A category of bean properties. */
export interface BeanCategory {
  readonly id: string;
  readonly displayName: MessageRef;
  readonly description?: MessageRef;
}

/** Describes how a {@link BeanNode} shows a plain object. */
export interface BeanSchema<T extends object> {
  /** The property that holds the bean's name. Renaming the node writes it. */
  readonly nameKey?: keyof T;
  /** The display name. Defaults to the `nameKey` value. */
  readonly displayName?: (bean: T) => string;
  readonly icon?: string | ((bean: T) => string | null);
  readonly shortDescription?: (bean: T) => string;
  /** Registers the bean in the node's lookup under this token, for interface types. */
  readonly token?: CapabilityToken<T>;
  readonly properties: readonly { [K in keyof T]: BeanProperty<T, K> }[keyof T][];
  /** Display names of the categories, in order. A `'properties'` category is added if used. */
  readonly categories?: readonly BeanCategory[];
}

/** What a {@link BeanNode} takes besides the bean and its schema. */
export type BeanNodeOptions = Omit<
  NodeOptions,
  'name' | 'displayName' | 'icon' | 'shortDescription' | 'propertySets'
> & {
  /** Called after a property (or the name) is changed, for example to save the bean. */
  readonly onChange?: (bean: unknown) => void | Promise<void>;
};

const DEFAULT_CATEGORY: BeanCategory = { id: 'properties', displayName: 'Properties' };

/**
 * A node over a plain object whose properties come from a typed schema: the `BeanNode`
 * equivalent. The bean is held in a signal and replaced (not mutated) on every edit, so anything
 * reading it updates. The node's lookup holds the current bean.
 *
 * @example
 * new BeanNode(customer, {
 *   nameKey: 'name',
 *   properties: [{ key: 'name', displayName: 'Name' }, { key: 'active', displayName: 'Active' }],
 * });
 */
export class BeanNode<T extends object> extends Node {
  /** The bean. Edits replace it. */
  readonly bean: WritableSignal<T>;
  private readonly sets: readonly PropertySet[];

  constructor(
    bean: T | WritableSignal<T>,
    private readonly schema: BeanSchema<T>,
    private readonly beanOptions: BeanNodeOptions = {},
  ) {
    const value = isSignal(bean) ? bean : signal(bean);
    const label = (b: T) =>
      schema.displayName?.(b) ?? (schema.nameKey ? stringOf(b[schema.nameKey]) : '');
    const icon = schema.icon;
    const description = schema.shortDescription;
    super({
      ...beanOptions,
      name: linkedSignal(() =>
        schema.nameKey ? stringOf(value()[schema.nameKey]) : label(value()),
      ),
      displayName: linkedSignal(() => label(value())),
      icon: linkedSignal(() => (typeof icon === 'function' ? icon(value()) : (icon ?? null))),
      shortDescription: linkedSignal(() => description?.(value()) ?? ''),
      lookup: new ProxyLookup(
        new BeanLookup(value, schema.token ?? null),
        ...(beanOptions.lookup ? [beanOptions.lookup] : []),
      ),
    });
    this.bean = value;
    this.sets = this.createSets();
  }

  override propertySets(): readonly PropertySet[] {
    return this.sets;
  }

  override canRename(): boolean {
    const key = this.schema.nameKey;
    return key !== undefined && !this.schema.properties.some((p) => p.key === key && p.readOnly);
  }

  override async setName(name: string): Promise<void> {
    const key = this.schema.nameKey;
    if (key === undefined) throw new Error('This node cannot be renamed.');
    await this.write(key, name as T[typeof key]);
  }

  /** Sets one key of the bean, validating it first, then calls `onChange`. */
  async write<K extends keyof T>(key: K, value: T[K]): Promise<void> {
    const current = untracked(this.bean);
    this.schema.properties.find((p) => p.key === key)?.validate?.(value, current);
    this.bean.set({ ...current, [key]: value });
    await this.beanOptions.onChange?.(untracked(this.bean));
  }

  private createSets(): readonly PropertySet[] {
    const categories = [...(this.schema.categories ?? [])];
    const used = new Set(this.schema.properties.map((p) => p.category ?? DEFAULT_CATEGORY.id));
    if (used.has(DEFAULT_CATEGORY.id) && !categories.some((c) => c.id === DEFAULT_CATEGORY.id)) {
      categories.unshift(DEFAULT_CATEGORY);
    }
    return categories
      .filter((c) => used.has(c.id))
      .map((category) => ({
        ...category,
        properties: this.schema.properties
          .filter((p) => (p.category ?? DEFAULT_CATEGORY.id) === category.id)
          .map((p) => this.toProperty(p as BeanProperty<T>)),
      }));
  }

  private toProperty(p: BeanProperty<T>) {
    const key = p.key;
    return property<T[keyof T]>({
      id: String(key),
      displayName: p.displayName ?? String(key),
      value: computed(() => this.bean()[key]),
      ...(p.readOnly ? {} : { set: (value) => this.write(key, value) }),
      ...(p.description !== undefined ? { description: p.description } : {}),
      ...(p.type !== undefined ? { type: p.type } : {}),
      ...(p.hidden !== undefined ? { hidden: p.hidden } : {}),
      ...(p.options !== undefined ? { options: p.options } : {}),
      ...(p.attrs !== undefined ? { attrs: p.attrs } : {}),
      ...(p.format !== undefined ? { format: p.format } : {}),
    });
  }
}

/** The current bean, matched by class and by the schema's token. */
class BeanLookup<T extends object> extends LookupBase {
  constructor(
    private readonly bean: () => T,
    private readonly token: CapabilityToken<T> | null,
  ) {
    super();
  }

  lookupAll<R>(key: LookupKey<R>): readonly R[] {
    const bean = this.bean();
    const matches = isCapabilityToken(key) ? key.name === this.token?.name : bean instanceof key;
    return matches ? [bean as unknown as R] : [];
  }
}

function stringOf(value: unknown): string {
  return formatValue(value);
}
