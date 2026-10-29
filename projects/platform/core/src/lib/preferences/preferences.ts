import { computed, inject, Injectable, Signal, signal } from '@angular/core';
import { Logger, LogService } from '../logging/log-service';
import { StorageService } from '../storage/storage-service';

/** A live, typed preference value. Read it like a signal; write it with `set`. */
export interface Preference<T> extends Signal<T> {
  readonly key: string;
  readonly defaultValue: T;
  /** Stores a value. It is persisted asynchronously. */
  set(value: T): void;
  /** Removes the stored value, so the preference reads its default again. */
  reset(): void;
}

/** Called after a preference changes. `value` is `undefined` when the key was reset. */
export type PreferenceListener = (key: string, value: unknown) => void;

/**
 * Typed, signal-backed preferences for one namespace (usually one module), persisted through
 * the {@link StorageService}. The `NbPreferences.forModule` equivalent.
 */
export class Preferences {
  private readonly values = signal<ReadonlyMap<string, unknown>>(new Map());
  private readonly cache = new Map<string, Preference<unknown>>();
  private readonly listeners = new Set<PreferenceListener>();
  private readonly storageNamespace: string;

  /** Resolves once the persisted values have been loaded. */
  readonly ready: Promise<void>;

  constructor(
    /** The namespace, usually a module id. */
    readonly namespace: string,
    private readonly storage: StorageService,
    private readonly logger: Logger,
  ) {
    this.storageNamespace = `prefs/${namespace}`;
    this.ready = this.load();
  }

  /**
   * Returns the preference `key`. Its type is the type of `defaultValue`. A stored value of a
   * different primitive type is ignored, so a changed default type cannot break readers.
   */
  get<T>(key: string, defaultValue: T): Preference<T> {
    const existing = this.cache.get(key);
    if (existing) return existing as Preference<T>;
    const value = computed(() => {
      const values = this.values();
      if (!values.has(key)) return defaultValue;
      const stored = values.get(key);
      return typeof stored === typeof defaultValue ? (stored as T) : defaultValue;
    });
    const preference: Preference<T> = Object.assign(value, {
      key,
      defaultValue,
      set: (next: T) => {
        this.write(key, next);
      },
      reset: () => {
        this.write(key, undefined);
      },
    });
    this.cache.set(key, preference);
    return preference;
  }

  /** The keys that currently have a stored value. */
  keys(): readonly string[] {
    return [...this.values().keys()].sort();
  }

  /** Calls `listener` after every change. Returns a function that stops listening. */
  onChange(listener: PreferenceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Removes every stored value in this namespace. */
  clear(): void {
    const keys = [...this.values().keys()];
    this.values.set(new Map());
    this.persist(this.storage.clear(this.storageNamespace));
    for (const key of keys) this.notify(key, undefined);
  }

  private write(key: string, value: unknown): void {
    this.values.update((values) => {
      const next = new Map(values);
      if (value === undefined) next.delete(key);
      else next.set(key, value);
      return next;
    });
    this.persist(
      value === undefined
        ? this.storage.delete(this.storageNamespace, key)
        : this.storage.set(this.storageNamespace, key, value),
    );
    this.notify(key, value);
  }

  private notify(key: string, value: unknown): void {
    for (const listener of this.listeners) listener(key, value);
  }

  private persist(operation: Promise<void>): void {
    operation.catch((error: unknown) => {
      this.logger.error(`Cannot persist preferences "${this.namespace}".`, error);
    });
  }

  private async load(): Promise<void> {
    try {
      const keys = await this.storage.keys(this.storageNamespace);
      const loaded = await Promise.all(
        keys.map(async (key) => [key, await this.storage.get(this.storageNamespace, key)] as const),
      );
      // Values written before loading finished win over the stored ones.
      this.values.update((current) => new Map([...loaded, ...current]));
    } catch (error) {
      this.logger.error(`Cannot load preferences "${this.namespace}".`, error);
    }
  }
}

/** Hands out one {@link Preferences} per namespace. */
@Injectable()
export class PreferencesService {
  private readonly storage = inject(StorageService);
  private readonly logger = inject(LogService).forSource('meridian.preferences');
  private readonly namespaces = new Map<string, Preferences>();

  /** The preferences of module `moduleId` (or any other namespace). */
  forModule(moduleId: string): Preferences {
    let preferences = this.namespaces.get(moduleId);
    if (!preferences) {
      preferences = new Preferences(moduleId, this.storage, this.logger);
      this.namespaces.set(moduleId, preferences);
    }
    return preferences;
  }
}
