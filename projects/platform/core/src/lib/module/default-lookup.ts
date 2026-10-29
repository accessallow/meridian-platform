import {
  computed,
  inject,
  Injectable,
  runInInjectionContext,
  signal,
  untracked,
} from '@angular/core';
import { LogService } from '../logging/log-service';
import { isCapabilityToken, LookupBase, LookupKey, lookupKeyName } from '../lookup/lookup';
import { ModuleContext, ServiceRegistration } from './module-descriptor';

const FAILED = Symbol('failed');

class ServiceItem {
  private created: unknown = undefined;
  private isCreated = false;

  constructor(
    readonly moduleId: string,
    readonly registration: ServiceRegistration,
    /** Global registration order, for stable sorting. */
    readonly order: number,
    private readonly context: ModuleContext,
    private readonly onError: (error: unknown) => void,
  ) {}

  matches(key: LookupKey<unknown>): boolean {
    const token = this.registration.token;
    if (isCapabilityToken(token)) return isCapabilityToken(key) && key.name === token.name;
    return !isCapabilityToken(key) && (token === key || token.prototype instanceof key);
  }

  /** The service instance, created on first use. {@link FAILED} if creating it threw. */
  get(): unknown {
    if (!this.isCreated) {
      this.isCreated = true;
      try {
        this.created = untracked(() => this.create());
      } catch (error) {
        this.created = FAILED;
        this.onError(error);
      }
    }
    return this.created;
  }

  private create(): unknown {
    const { useClass, useFactory, useValue } = this.registration;
    if (useClass) return this.context.injector.get(useClass);
    if (useFactory)
      return runInInjectionContext(this.context.injector, () => useFactory(this.context));
    if ('useValue' in this.registration) return useValue;
    throw new Error('The registration has no useClass, useFactory or useValue.');
  }
}

/**
 * The global service registry: every service registered by every enabled module
 * (`Lookup.getDefault()`). Services for a key are ordered by `position`, and a registration listed
 * in an enabled module's `supersedes` is hidden. Enabling and disabling modules updates live
 * results, so a consumer of `result(key)` sees a replacement implementation immediately.
 *
 * Inject it as `DefaultLookup`, or call `defaultLookup()` in an injection context.
 */
@Injectable()
export class DefaultLookup extends LookupBase {
  private readonly logger = inject(LogService).forSource('meridian.lookup');
  private readonly items = signal<readonly ServiceItem[]>([]);
  private nextOrder = 0;

  private readonly visible = computed(() => {
    const items = this.items();
    const superseded = new Set(items.flatMap((i) => i.registration.supersedes ?? []));
    return items
      .filter((i) => i.registration.id === undefined || !superseded.has(i.registration.id))
      .sort((a, b) => {
        const pa = a.registration.position;
        const pb = b.registration.position;
        if (pa !== undefined && pb !== undefined) return pa - pb || a.order - b.order;
        if (pa !== undefined) return -1;
        if (pb !== undefined) return 1;
        return a.order - b.order;
      });
  });

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    return this.visible()
      .filter((item) => item.matches(key))
      .map((item) => item.get())
      .filter((instance): instance is T => instance !== FAILED);
  }

  /** Ids of the registrations currently hidden by `supersedes`. */
  superseded(): readonly string[] {
    const visible = new Set(this.visible());
    return this.items().flatMap((i) => {
      const id = i.registration.id;
      return !visible.has(i) && id !== undefined ? [id] : [];
    });
  }

  /** @internal Adds a module's services. Called by the module manager. */
  register(context: ModuleContext, registrations: readonly ServiceRegistration[]): void {
    const items = registrations.map(
      (registration) =>
        new ServiceItem(context.id, registration, this.nextOrder++, context, (error) => {
          this.logger.error(
            `Creating service ${describe(registration)} of module "${context.id}" failed.`,
            error,
          );
        }),
    );
    this.items.update((current) => [...current.filter((i) => i.moduleId !== context.id), ...items]);
  }

  /** @internal Removes a module's services. */
  unregister(moduleId: string): void {
    this.items.update((current) => current.filter((i) => i.moduleId !== moduleId));
  }
}

function describe(registration: ServiceRegistration): string {
  return registration.id ? `"${registration.id}"` : `for ${lookupKeyName(registration.token)}`;
}
