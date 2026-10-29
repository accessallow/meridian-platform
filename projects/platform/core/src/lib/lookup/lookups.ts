import { inject } from '@angular/core';
import { ContributionRegistry } from '../registry/contribution-registry';
import { FolderLookup } from '../registry/folder-lookup';
import { Lookup, LookupBase, LookupKey, matchesKey } from './lookup';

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
