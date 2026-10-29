import { Signal, signal } from '@angular/core';
import { Lookup, LookupBase, LookupKey } from './lookup';

/**
 * A {@link Lookup} that merges other lookups, in order. The delegates can be switched at runtime
 * with {@link ProxyLookup.setLookups}, and live results follow the switch.
 *
 * An object present in several delegates is returned once, at its first position.
 */
export class ProxyLookup extends LookupBase {
  private readonly delegates = signal<readonly Lookup[]>([]);

  /** The current delegates. */
  readonly lookups: Signal<readonly Lookup[]> = this.delegates.asReadonly();

  constructor(...lookups: Lookup[]) {
    super();
    this.delegates.set(lookups);
  }

  /** Replaces the delegates. */
  setLookups(...lookups: Lookup[]): void {
    this.delegates.set(lookups);
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    const seen = new Set<T>();
    for (const lookup of this.delegates()) {
      for (const instance of lookup.lookupAll(key)) seen.add(instance);
    }
    return [...seen];
  }
}
