import { inject } from '@angular/core';
import { ContributionRegistry } from '../registry/contribution-registry';
import { FolderLookup } from '../registry/folder-lookup';
import { CapabilityToken, Lookup, LookupBase, LookupKey, matchesKey } from './lookup';

const NO_CAPABILITIES: ReadonlySet<string> = new Set();

class FixedLookup extends LookupBase {
  constructor(private readonly instances: readonly object[]) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    return this.instances.filter((i) => matchesKey(key, i, NO_CAPABILITIES)) as T[];
  }
}

class ExcludingLookup extends LookupBase {
  constructor(
    private readonly delegate: Lookup,
    private readonly excluded: readonly LookupKey<unknown>[],
  ) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    if (this.excluded.includes(key)) return [];
    const hidden = new Set(this.excluded.flatMap((k) => this.delegate.lookupAll(k)));
    return this.delegate.lookupAll(key).filter((i) => !hidden.has(i));
  }
}

/** A fixed set of objects, each under the capabilities it was given with. */
class KeyedLookup extends LookupBase {
  constructor(private readonly entries: readonly (readonly [CapabilityToken<object>, object])[]) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    const found = this.entries.filter(([token, instance]) =>
      matchesKey(key, instance, new Set([token.name])),
    );
    return [
      ...new Set(found.map(([, instance]) => instance)),
    ] as readonly unknown[] as readonly T[];
  }
}

const EMPTY: Lookup = new FixedLookup([]);

/** Factories for common lookups. */
export const Lookups = {
  /** A lookup over a fixed set of objects, matched by class only. */
  fixed(...instances: object[]): Lookup {
    return new FixedLookup([...new Set(instances)]);
  },

  /** A lookup holding exactly one object. */
  singleton(instance: object): Lookup {
    return new FixedLookup([instance]);
  },

  /**
   * A lookup over a fixed set of objects, each under a capability. Unlike an
   * {@link AbstractLookup} it writes no signals, so it can be created inside a `computed`.
   *
   * @example
   * Lookups.keyed([Customer, customer], [Openable, opener])
   */
  keyed<const T extends readonly object[]>(
    ...entries: { readonly [I in keyof T]: readonly [CapabilityToken<T[I]>, T[I]] }
  ): Lookup {
    return new KeyedLookup(
      entries as readonly unknown[] as readonly (readonly [CapabilityToken<object>, object])[],
    );
  },

  /** The empty lookup. */
  empty(): Lookup {
    return EMPTY;
  },

  /**
   * A view of `lookup` without the objects that match any of `keys`.
   * Excluding by capability token removes the objects registered under it.
   */
  exclude(lookup: Lookup, ...keys: LookupKey<unknown>[]): Lookup {
    return new ExcludingLookup(lookup, keys);
  },

  /**
   * A lookup over the instances of the registry folder `folder`, the way named extension points
   * are built (see {@link FolderLookup}). Without `registry`, it must be called in an injection
   * context.
   */
  forPath(folder: string, registry: ContributionRegistry = inject(ContributionRegistry)): Lookup {
    return new FolderLookup(registry.folder(folder));
  },
} as const;
