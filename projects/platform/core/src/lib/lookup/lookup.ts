import { computed, Signal } from '@angular/core';

/**
 * A runtime key for a capability that has no class at runtime, such as a TypeScript interface.
 * Create one with {@link capability}.
 */
export interface CapabilityToken<T> {
  readonly kind: 'capability';
  /** Globally unique name, for example `'crm.CustomerRepository'`. */
  readonly name: string;
  /** Phantom member that carries the capability's type. It is never set at runtime. */
  readonly __type?: T;
}

/** A class used as a lookup key. Instances of the class and of its subclasses match. */
export type ClassKey<T> = abstract new (...args: never[]) => T;

/**
 * What a {@link Lookup} is queried by: a class (matched with `instanceof`, so subclasses match, as
 * in Java) or a {@link CapabilityToken} (matched against objects registered with that token).
 */
export type LookupKey<T> = ClassKey<T> | CapabilityToken<T>;

const capabilities = new Map<string, CapabilityToken<unknown>>();

/**
 * Returns the capability token with the given name.
 *
 * Tokens are interned: every call with the same name returns the same token, so a separately
 * built plugin that declares `capability('crm.CustomerRepository')` shares the key with the host.
 *
 * @example
 * export interface Openable { open(): void }
 * export const Openable = capability<Openable>('meridian.Openable');
 */
export function capability<T>(name: string): CapabilityToken<T> {
  let token = capabilities.get(name);
  if (!token) {
    token = Object.freeze({ kind: 'capability', name });
    capabilities.set(name, token);
  }
  return token as CapabilityToken<T>;
}

/** Returns whether `key` is a {@link CapabilityToken} rather than a class. */
export function isCapabilityToken(key: LookupKey<unknown>): key is CapabilityToken<unknown> {
  return typeof key === 'object';
}

/** A human-readable name for a key, for diagnostics. */
export function lookupKeyName(key: LookupKey<unknown>): string {
  return isCapabilityToken(key) ? key.name : key.name || '(anonymous class)';
}

/**
 * A bag of objects queried by type: the Meridian equivalent of `org.openide.util.Lookup`.
 *
 * Lookups are reactive. Reading one inside a signal context (a `computed`, an `effect` or a
 * template) tracks it, so the reader updates when matching objects are added or removed.
 */
export interface Lookup {
  /** The first matching object, or `null`. */
  lookup<T>(key: LookupKey<T>): T | null;
  /** All matching objects, in lookup order. */
  lookupAll<T>(key: LookupKey<T>): readonly T[];
  /** A live, cached view of the matching objects. */
  result<T>(key: LookupKey<T>): LookupResult<T>;
}

/**
 * An object that has a {@link Lookup}: the `Lookup.Provider` equivalent. Nodes are lookup
 * providers, so a view whose activated nodes are providers exposes their lookups as its own.
 */
export interface LookupProvider {
  readonly lookup: Lookup;
}

/** Returns whether `value` is a {@link LookupProvider}. */
export function isLookupProvider(value: unknown): value is LookupProvider {
  if (typeof value !== 'object' || value === null || !('lookup' in value)) return false;
  const lookup = value.lookup;
  return (
    typeof lookup === 'object' &&
    lookup !== null &&
    typeof (lookup as Partial<Lookup>).lookupAll === 'function'
  );
}

/** Live view of the objects in a {@link Lookup} that match one key. */
export interface LookupResult<T> {
  /** All matching objects. Notifies only when the set or order of matching objects changes. */
  readonly instances: Signal<readonly T[]>;
  /** The first matching object, or `null`. */
  readonly first: Signal<T | null>;
}

/**
 * Base class for Lookup implementations. Subclasses implement {@link LookupBase.lookupAll} by
 * reading signals, and get `lookup` and cached, fine-grained `result`s for free.
 */
export abstract class LookupBase implements Lookup {
  private readonly results = new Map<LookupKey<unknown>, LookupResult<unknown>>();

  abstract lookupAll<T>(key: LookupKey<T>): readonly T[];

  lookup<T>(key: LookupKey<T>): T | null {
    return this.lookupAll(key)[0] ?? null;
  }

  result<T>(key: LookupKey<T>): LookupResult<T> {
    let result = this.results.get(key);
    if (!result) {
      const instances = computed(() => this.lookupAll(key), { equal: sameItems });
      result = { instances, first: computed(() => instances()[0] ?? null) };
      this.results.set(key, result);
    }
    return result as LookupResult<T>;
  }
}

/** Shallow, identity-based array equality. */
export function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Whether an object with the given registered capability names matches `key`. */
export function matchesKey(
  key: LookupKey<unknown>,
  instance: unknown,
  capabilityNames: ReadonlySet<string>,
): boolean {
  return isCapabilityToken(key) ? capabilityNames.has(key.name) : instance instanceof key;
}
