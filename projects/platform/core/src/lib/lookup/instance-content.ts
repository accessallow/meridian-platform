import { Signal, signal } from '@angular/core';
import { CapabilityToken, LookupBase, LookupKey, matchesKey } from './lookup';

/** One object held by an {@link InstanceContent}, with the capability names it is registered under. */
export interface ContentEntry {
  readonly instance: object;
  readonly capabilities: ReadonlySet<string>;
}

/**
 * The mutable contents of an {@link AbstractLookup}. Changes are visible immediately to every
 * reader of the lookup, and live results update.
 *
 * Use it to give a view or a domain object capabilities that come and go, for example adding a
 * `Savable` when a document becomes dirty and removing it once saved.
 */
export class InstanceContent {
  private readonly content = signal<readonly ContentEntry[]>([]);

  /** The current entries, in insertion order. */
  readonly entries: Signal<readonly ContentEntry[]> = this.content.asReadonly();

  /**
   * Adds `instance`. It matches class keys by `instanceof`, and each given capability token.
   * Adding an object that is already present keeps its position and adds the new capabilities.
   */
  add(instance: object, ...capabilities: readonly CapabilityToken<unknown>[]): void {
    const names = capabilities.map((c) => c.name);
    this.content.update((entries) => {
      const index = entries.findIndex((e) => e.instance === instance);
      const existing = entries[index];
      if (!existing) return [...entries, { instance, capabilities: new Set(names) }];
      if (names.every((n) => existing.capabilities.has(n))) return entries;
      const merged = { instance, capabilities: new Set([...existing.capabilities, ...names]) };
      return entries.map((e, i) => (i === index ? merged : e));
    });
  }

  /** Removes `instance`, if present. */
  remove(instance: object): void {
    this.content.update((entries) =>
      entries.some((e) => e.instance === instance)
        ? entries.filter((e) => e.instance !== instance)
        : entries,
    );
  }

  /** Replaces all contents with `instances` (registered without capability tokens). */
  set(instances: readonly object[]): void {
    this.content.set(
      [...new Set(instances)].map((instance) => ({ instance, capabilities: new Set() })),
    );
  }

  /** Removes everything. */
  clear(): void {
    this.content.set([]);
  }
}

/** A {@link Lookup} over the objects of an {@link InstanceContent}. */
export class AbstractLookup extends LookupBase {
  constructor(private readonly content: InstanceContent = new InstanceContent()) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    return this.content
      .entries()
      .filter((e) => matchesKey(key, e.instance, e.capabilities))
      .map((e) => e.instance as T);
  }
}
