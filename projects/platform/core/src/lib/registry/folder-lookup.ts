import { signal, untracked } from '@angular/core';
import { isCapabilityToken, LookupBase, LookupKey } from '../lookup/lookup';
import { ContributionFolder } from './contribution-registry';
import { ResolvedEntry } from './layer';

/**
 * A Lookup over the instances of a registry folder's entries (`Lookups.forPath`). Entries are
 * instantiated lazily: an instance appears in the lookup once its code has loaded, and live
 * results update when it does.
 *
 * Class keys match instances with `instanceof`, which requires creating them. Capability tokens
 * match entries whose `instanceOf` attribute (a string or string array) names the token, so a
 * token query only loads the entries that declare it, like NetBeans' `instanceOf` attribute.
 */
export class FolderLookup extends LookupBase {
  /** Bumped when an instance finishes loading, so readers re-evaluate. */
  private readonly loads = signal(0);
  private readonly loading = new Set<ResolvedEntry>();

  constructor(private readonly folder: ContributionFolder) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    this.loads();
    const found: T[] = [];
    for (const entry of this.folder.entries()) {
      if (!entry.hasInstance) continue;
      if (isCapabilityToken(key) && !declares(entry, key.name)) continue;
      let instance = entry.loadedInstance();
      if (instance === undefined) {
        this.load(entry);
        // A synchronous factory has produced its instance already.
        instance = entry.loadedInstance();
      }
      if (instance !== undefined && (isCapabilityToken(key) || instance instanceof key)) {
        found.push(instance as T);
      }
    }
    return found;
  }

  private load(entry: ResolvedEntry): void {
    if (this.loading.has(entry)) return;
    this.loading.add(entry);
    untracked(() => entry.instance()).then(
      () => {
        this.loading.delete(entry);
        this.loads.update((n) => n + 1);
      },
      () => {
        // The registry has logged the failure; a later query may retry.
        this.loading.delete(entry);
      },
    );
  }
}

function declares(entry: ResolvedEntry, name: string): boolean {
  const declared = entry.attrs['instanceOf'];
  return Array.isArray(declared) ? declared.includes(name) : declared === name;
}
