import { Injectable, Signal, signal } from '@angular/core';
import { Lookup } from './lookup';
import { ProxyLookup } from './proxy-lookup';

/**
 * Selection as context: the `Utilities.actionsGlobalContext()` equivalent.
 *
 * {@link GlobalContext.lookup} always delegates to the lookup of the active view, which in turn
 * reflects that view's selection. Context-aware actions, the Properties view and the Navigator
 * read it to react to "what is selected in the active window" without knowing who produced it.
 * The window system calls {@link GlobalContext.setActiveLookup} when activation changes.
 */
@Injectable()
export class GlobalContext {
  private readonly proxy = new ProxyLookup();
  private readonly active = signal<Lookup | null>(null);

  /** The active view's lookup, followed live. */
  readonly lookup: Lookup = this.proxy;

  /** The lookup currently delegated to, or `null` when no view is active. */
  readonly activeLookup: Signal<Lookup | null> = this.active.asReadonly();

  /** Makes `lookup` the context, or clears it with `null`. */
  setActiveLookup(lookup: Lookup | null): void {
    this.active.set(lookup);
    if (lookup) this.proxy.setLookups(lookup);
    else this.proxy.setLookups();
  }
}
