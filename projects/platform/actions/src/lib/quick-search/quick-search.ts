import { computed, inject, Injectable, runInInjectionContext, Signal, Type } from '@angular/core';
import {
  capability,
  ContributionRegistry,
  I18nService,
  LayerEntry,
  LogService,
  MessageRef,
  ModuleManager,
  ResolvedEntry,
} from '@meridian/core';

/** One Quick Search result. */
export interface QuickSearchItem {
  readonly id: string;
  readonly title: string;
  readonly detail?: string;
  readonly icon?: string;
  /** A keyboard shortcut to show, e.g. for actions. */
  readonly shortcut?: string;
  /** Higher sorts first. */
  readonly score: number;
  /** Matched ranges of `title`, `[start, end)`, for highlighting. */
  readonly ranges?: readonly (readonly [number, number])[];
  run(): void | Promise<void>;
}

/**
 * A source of Quick Search results. Register one in the `QuickSearch` folder with
 * {@link quickSearchProvider}. A provider may be a class: it is then created in its module's
 * injector, so it can `inject()` services.
 */
export interface QuickSearchProvider {
  search(
    query: string,
    signal: AbortSignal,
  ): readonly QuickSearchItem[] | Promise<readonly QuickSearchItem[]>;
}

/** Lookup key and `instanceOf` name of Quick Search providers. */
export const QuickSearchProvider = capability<QuickSearchProvider>('meridian.QuickSearchProvider');

/** Results of one provider. */
export interface QuickSearchGroup {
  readonly providerId: string;
  readonly category: string;
  readonly items: readonly QuickSearchItem[];
}

/** Options for {@link QuickSearchService.search}. */
export interface QuickSearchOptions {
  /** Only these provider ids. Default: all. */
  readonly providers?: readonly string[];
  /** Results per provider. Default 8. */
  readonly limit?: number;
  /** Cancels the search. */
  readonly signal?: AbortSignal;
}

type ProviderFactory = () =>
  | QuickSearchProvider
  | Type<QuickSearchProvider>
  | Promise<QuickSearchProvider | Type<QuickSearchProvider>>;

/** A `QuickSearch` folder entry for a provider. The factory usually imports it lazily. */
export function quickSearchProvider(
  id: string,
  options: {
    readonly category: MessageRef;
    readonly position?: number;
    readonly provider: ProviderFactory;
  },
): LayerEntry {
  return {
    id,
    ...(options.position !== undefined ? { position: options.position } : {}),
    attrs: { category: options.category, instanceOf: QuickSearchProvider.name },
    instance: options.provider,
  };
}

/** Runs searches across the registered providers (the Quick Search box and command palette). */
@Injectable()
export class QuickSearchService {
  private readonly registry = inject(ContributionRegistry);
  private readonly modules = inject(ModuleManager);
  private readonly i18n = inject(I18nService);
  private readonly logger = inject(LogService).forSource('meridian.quicksearch');
  private readonly created = new WeakMap<object, QuickSearchProvider>();

  /** The registered provider entries, in order. */
  readonly providers: Signal<readonly ResolvedEntry[]> = computed(() =>
    this.registry.folder('QuickSearch').entries(),
  );

  /** Searches every provider (or those chosen) and returns non-empty groups in provider order. */
  async search(query: string, options: QuickSearchOptions = {}): Promise<QuickSearchGroup[]> {
    const signal = options.signal ?? new AbortController().signal;
    const entries = this.providers().filter(
      (e) => !options.providers || options.providers.includes(e.id),
    );
    const groups = await Promise.all(
      entries.map(async (entry): Promise<QuickSearchGroup | null> => {
        try {
          const provider = await this.providerFor(entry);
          if (!provider || signal.aborted) return null;
          const items = [...(await provider.search(query, signal))]
            .sort((a, b) => b.score - a.score)
            .slice(0, options.limit ?? 8);
          const category = entry.attrs['category'] as MessageRef | undefined;
          return { providerId: entry.id, category: this.i18n.format(category ?? entry.id), items };
        } catch (error) {
          if (!signal.aborted)
            this.logger.error(`Quick Search provider "${entry.id}" failed.`, error);
          return null;
        }
      }),
    );
    if (signal.aborted) return [];
    return groups.filter((g): g is QuickSearchGroup => g !== null && g.items.length > 0);
  }

  private async providerFor(entry: ResolvedEntry): Promise<QuickSearchProvider | null> {
    const instance = await entry.instance();
    if (typeof instance === 'function') {
      let provider = this.created.get(instance);
      if (!provider) {
        const type = instance as Type<QuickSearchProvider>;
        provider = runInInjectionContext(this.modules.injectorFor(entry), () => new type());
        this.created.set(instance, provider);
      }
      return provider;
    }
    if (typeof instance === 'object' && instance !== null && 'search' in instance) {
      return instance as QuickSearchProvider;
    }
    this.logger.warn(`Quick Search entry "${entry.id}" is not a provider.`);
    return null;
  }
}
