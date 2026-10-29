import { inject, Provider, ProviderToken, Signal } from '@angular/core';
import { DefaultLookup } from '../module/default-lookup';
import { Lookup, LookupKey, lookupKeyName } from './lookup';

/**
 * The default lookup: services of all enabled modules (`Lookup.getDefault()`).
 * Must be called in an injection context.
 */
export function defaultLookup(): Lookup {
  return inject(DefaultLookup);
}

/** Options for {@link injectLookup}. */
export interface InjectLookupOptions {
  /** Return `null` instead of throwing when nothing matches. */
  readonly optional?: boolean;
  /** The lookup to query. Default: the default lookup. */
  readonly lookup?: Lookup;
}

/**
 * Looks up `key` now, like `inject()` for lookup services. Throws when nothing matches. Must be
 * called in an injection context unless `options.lookup` is given.
 *
 * The result is a snapshot. Use {@link lookupSignal} to follow a service that can be replaced at
 * runtime, for example when a module is enabled that supersedes it.
 */
export function injectLookup<T>(
  key: LookupKey<T>,
  options?: InjectLookupOptions & { optional?: false },
): T;
export function injectLookup<T>(
  key: LookupKey<T>,
  options: InjectLookupOptions & { optional: true },
): T | null;
export function injectLookup<T>(key: LookupKey<T>, options: InjectLookupOptions = {}): T | null {
  const found = (options.lookup ?? inject(DefaultLookup)).lookup(key);
  if (found === null && !options.optional) {
    throw new Error(`No enabled module provides ${lookupKeyName(key)} in the lookup.`);
  }
  return found;
}

/**
 * A live signal of the first match for `key` in `lookup` (default: the default lookup). Must be
 * called in an injection context unless `lookup` is given.
 */
export function lookupSignal<T>(key: LookupKey<T>, lookup?: Lookup): Signal<T | null> {
  return (lookup ?? inject(DefaultLookup)).result(key).first;
}

/**
 * Lets ordinary Angular code `inject(token)` a lookup service, the bridge from Lookup to DI.
 * The service is looked up once, when the token is first injected.
 *
 * Use DI inside a module, between its own classes. Use Lookup across modules, where the provider
 * is unknown and may change at runtime.
 */
export function provideFromLookup<T>(token: ProviderToken<T>, key: LookupKey<T>): Provider {
  return { provide: token, useFactory: () => injectLookup(key) };
}
