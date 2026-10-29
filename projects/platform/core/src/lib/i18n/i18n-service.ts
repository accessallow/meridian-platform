import {
  computed,
  inject,
  Injectable,
  InjectionToken,
  isSignal,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import { LogService } from '../logging/log-service';
import { formatMessage } from './icu';
import {
  isLocalizedMessage,
  MessageBundle,
  MessageBundleLoader,
  MessageParams,
  MessageRef,
} from './message';

/** Locale settings for the {@link I18nService}. */
export interface I18nOptions {
  /** The initial locale. Default: {@link I18nOptions.defaultLocale}. */
  readonly locale?: string;
  /** The locale whose bundles are the last fallback. Default `'en'`. */
  readonly defaultLocale?: string;
}

/** Configures the {@link I18nService}. Provided by `provideMeridianPlatform`. */
export const I18N_OPTIONS = new InjectionToken<I18nOptions>('I18N_OPTIONS', {
  factory: () => ({}),
});

type Loaded = ReadonlyMap<string /* locale */, ReadonlyMap<string /* source */, MessageBundle>>;

/**
 * Runtime internationalisation with ICU message format.
 *
 * Every enabled module contributes lazily loaded bundles per locale. The locale can be switched
 * at runtime, and every `text()` signal updates. Keys are global; when two modules define the same
 * key, the module enabled later wins. Overrides (branding) win over every module.
 *
 * Lookup order for a key in locale `de-CH`: overrides then modules for `de-CH`, then `de`, then the
 * default locale. A missing key shows the message's fallback, or the key itself.
 */
@Injectable()
export class I18nService {
  private readonly options = inject(I18N_OPTIONS);
  private readonly logger = inject(LogService).forSource('meridian.i18n');
  private readonly sources = new Map<string, Readonly<Record<string, MessageBundleLoader>>>();
  private readonly order = signal<readonly string[]>([]);
  private readonly loaded = signal<Loaded>(new Map());
  private readonly overrides = signal<Readonly<Record<string, MessageBundle>>>({});
  private readonly current = signal(this.options.locale ?? this.options.defaultLocale ?? 'en');
  private readonly missing = new Set<string>();

  /** The locale used when nothing more specific defines a key. */
  readonly defaultLocale = this.options.defaultLocale ?? 'en';

  /** The current locale. */
  readonly locale: Signal<string> = this.current.asReadonly();

  /** Every locale some module or override has messages for, sorted. */
  readonly availableLocales: Signal<readonly string[]> = computed(() => {
    this.order();
    const locales = new Set([this.defaultLocale, ...Object.keys(this.overrides())]);
    for (const messages of this.sources.values())
      for (const l of Object.keys(messages)) locales.add(l);
    return [...locales].sort();
  });

  /** Switches the locale once the bundles for it are loaded. */
  async setLocale(locale: string): Promise<void> {
    await Promise.all([...this.sources.keys()].map((source) => this.load(source, locale)));
    this.current.set(locale);
  }

  /**
   * Adds a module's bundles and loads those needed for the current locale. Called by the module
   * system when a module is enabled.
   */
  async addMessages(
    source: string,
    messages: Readonly<Record<string, MessageBundleLoader>>,
  ): Promise<void> {
    this.sources.set(source, messages);
    await this.load(source, untracked(this.current));
    this.order.update((order) => [...order.filter((s) => s !== source), source]);
  }

  /** Removes a module's bundles. */
  removeMessages(source: string): void {
    this.sources.delete(source);
    this.order.update((order) => order.filter((s) => s !== source));
    this.loaded.update((loaded) => {
      const next = new Map<string, ReadonlyMap<string, MessageBundle>>();
      for (const [locale, bundles] of loaded) {
        next.set(locale, new Map([...bundles].filter(([s]) => s !== source)));
      }
      return next;
    });
  }

  /** Sets messages that override every module, per locale. The branding overlay uses this. */
  setOverrides(overrides: Readonly<Record<string, MessageBundle>>): void {
    this.overrides.set(overrides);
  }

  /** A live, formatted text for `ref`. `params` are merged over the message's own params. */
  text(ref: MessageRef, params?: MessageParams): Signal<string> {
    return computed(() => this.format(ref, params));
  }

  /**
   * Formats `ref` now. Reads signals, so calling it inside a `computed` or template tracks the
   * locale, the loaded bundles and any signal-valued params.
   */
  format(ref: MessageRef, params?: MessageParams): string {
    if (!isLocalizedMessage(ref)) return ref;
    const locale = this.current();
    const pattern = this.pattern(ref.key, locale);
    if (pattern === null) {
      this.reportMissing(ref.key, locale);
      return ref.fallback ?? ref.key;
    }
    const values: Record<string, unknown> = {};
    for (const [name, value] of Object.entries({ ...ref.params, ...params })) {
      values[name] = isSignal(value) ? value() : value;
    }
    try {
      return formatMessage(pattern, values, locale);
    } catch (error) {
      this.logger.error(`Cannot format message "${ref.key}".`, error);
      return pattern;
    }
  }

  /** Whether some bundle for the current locale chain defines `key`. */
  has(key: string): boolean {
    return this.pattern(key, this.current()) !== null;
  }

  private pattern(key: string, locale: string): string | null {
    const loaded = this.loaded();
    const order = this.order();
    const overrides = this.overrides();
    for (const l of this.chain(locale)) {
      const override = overrides[l]?.[key];
      if (override !== undefined) return override;
      const bundles = loaded.get(l);
      if (!bundles) continue;
      for (let i = order.length - 1; i >= 0; i--) {
        const source = order[i];
        const value = source === undefined ? undefined : bundles.get(source)?.[key];
        if (value !== undefined) return value;
      }
    }
    return null;
  }

  /** `de-CH` -> `de-CH`, `de`, then the default locale. */
  private chain(locale: string): string[] {
    const chain: string[] = [];
    const parts = locale.split('-');
    for (let i = parts.length; i > 0; i--) chain.push(parts.slice(0, i).join('-'));
    if (!chain.includes(this.defaultLocale)) chain.push(this.defaultLocale);
    return chain;
  }

  private async load(source: string, locale: string): Promise<void> {
    const messages = this.sources.get(source);
    if (!messages) return;
    for (const l of this.chain(locale)) {
      const loader = messages[l];
      if (!loader || untracked(this.loaded).get(l)?.has(source)) continue;
      try {
        const result = await loader();
        const bundle: MessageBundle =
          'default' in result && typeof result.default === 'object'
            ? result.default
            : (result as MessageBundle);
        this.warnOnConflicts(source, l, bundle);
        this.loaded.update((loaded) => {
          const next = new Map(loaded);
          next.set(l, new Map([...(loaded.get(l) ?? []), [source, bundle]]));
          return next;
        });
      } catch (error) {
        this.logger.error(`Cannot load "${l}" messages of "${source}".`, error);
      }
    }
  }

  private warnOnConflicts(source: string, locale: string, bundle: MessageBundle): void {
    for (const [other, existing] of untracked(this.loaded).get(locale) ?? []) {
      if (other === source) continue;
      const shared = Object.keys(bundle).filter((key) => key in existing);
      if (shared.length > 0) {
        this.logger.warn(
          `"${source}" redefines ${String(shared.length)} "${locale}" message key(s) of "${other}": ${shared.join(', ')}.`,
        );
      }
    }
  }

  private reportMissing(key: string, locale: string): void {
    const id = `${locale}|${key}`;
    if (this.missing.has(id)) return;
    this.missing.add(id);
    this.logger.warn(`Missing message "${key}" for locale "${locale}".`);
  }
}
