import {
  computed,
  createEnvironmentInjector,
  EnvironmentInjector,
  inject,
  Injectable,
  InjectionToken,
  OnDestroy,
  runInInjectionContext,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import { I18nService } from '../i18n/i18n-service';
import { msg } from '../i18n/message';
import { Logger, LogService } from '../logging/log-service';
import { Lookup } from '../lookup/lookup';
import { Preferences, PreferencesService } from '../preferences/preferences';
import { ContributionRegistry } from '../registry/contribution-registry';
import type { ResolvedEntry } from '../registry/layer';
import { StorageService } from '../storage/storage-service';
import { DefaultLookup } from './default-lookup';
import { ModuleContext, ModuleDescriptor, ModuleMessages } from './module-descriptor';
import { EnableReason, ModuleDiagnostic, Resolution, resolveModules } from './resolver';

/** The lifecycle state of an installed module. */
export type ModuleState =
  'installed' | 'resolved' | 'enabling' | 'enabled' | 'disabling' | 'failed';

/** A snapshot of one installed module. */
export interface ModuleInfo {
  readonly id: string;
  readonly descriptor: ModuleDescriptor;
  readonly state: ModuleState;
  /** Why it is enabled, if it is. */
  readonly reason: EnableReason | null;
  /** Errors and warnings about it from the last resolution or activation. */
  readonly diagnostics: readonly ModuleDiagnostic[];
}

/** A requested change to the set of enabled modules. */
export interface ModuleChange {
  readonly enable?: readonly string[];
  readonly disable?: readonly string[];
}

/** What a {@link ModuleChange} would do. Shown in dependency-resolution previews. */
export interface ModuleChangePlan {
  /** Modules that would be enabled, in enable order. */
  readonly toEnable: readonly string[];
  /** Modules that would be disabled, in disable order. */
  readonly toDisable: readonly string[];
  readonly diagnostics: readonly ModuleDiagnostic[];
  readonly resolution: Resolution;
}

/** What applying a {@link ModuleChange} did. */
export interface ModuleChangeResult extends ModuleChangePlan {
  /** `false` if a disable guard vetoed the change; nothing was changed. */
  readonly applied: boolean;
  /** Modules whose activation failed. */
  readonly failed: readonly string[];
}

/** Options for {@link ModuleManager.apply}. */
export interface ApplyOptions {
  /** Remember the change as the user's choice. Default `true`. */
  readonly persist?: boolean;
  /** Called before each module is enabled, for startup progress. */
  readonly onProgress?: (done: number, total: number, moduleId: string) => void;
}

/**
 * Asked before modules are disabled, for example by the window system, which closes the modules'
 * views after asking each view's `canClose`. Returning `false` vetoes the change.
 */
export type ModuleDisableGuard = (moduleIds: readonly string[]) => boolean | Promise<boolean>;

/** The {@link ModuleContext} of the module whose injector this is. */
export const MODULE_CONTEXT = new InjectionToken<ModuleContext>('MODULE_CONTEXT');

interface Overrides {
  readonly enabled: readonly string[];
  readonly disabled: readonly string[];
}

interface ActiveModule {
  readonly context: ActiveModuleContext;
  readonly injector: EnvironmentInjector;
}

const NAMESPACE = 'meridian.modules';
const OVERRIDES_KEY = 'overrides';

/**
 * Keeps the installed modules, resolves which can be enabled, and enables and disables them at
 * runtime: the runtime container.
 *
 * Enabling a module creates its child injector, loads its messages, registers its services and
 * layer, and then calls `activate`. Disabling reverses this, after asking the disable guards.
 * Changes are serialised, so concurrent calls run one after another.
 */
@Injectable()
export class ModuleManager implements OnDestroy {
  private readonly injector = inject(EnvironmentInjector);
  private readonly logService = inject(LogService);
  private readonly logger = this.logService.forSource('meridian.modules');
  private readonly storage = inject(StorageService);
  private readonly registry = inject(ContributionRegistry);
  private readonly defaultLookup = inject(DefaultLookup);
  private readonly i18n = inject(I18nService);
  private readonly preferences = inject(PreferencesService);

  private readonly known = signal<readonly ModuleDescriptor[]>([]);
  private readonly states = signal<ReadonlyMap<string, ModuleState>>(new Map());
  private readonly lastDiagnostics = signal<readonly ModuleDiagnostic[]>([]);
  private readonly lastReasons = signal<ReadonlyMap<string, EnableReason>>(new Map());
  private readonly order = signal<readonly string[]>([]);
  private readonly overrides = signal<Overrides>({ enabled: [], disabled: [] });
  private readonly active = new Map<string, ActiveModule>();
  private readonly guards = new Set<ModuleDisableGuard>();
  private queue: Promise<unknown> = Promise.resolve();
  private showing = false;

  /** Enabled module ids, in enable order. */
  readonly enabled: Signal<readonly string[]> = this.order.asReadonly();

  /** Diagnostics from the last change. */
  readonly diagnostics: Signal<readonly ModuleDiagnostic[]> = this.lastDiagnostics.asReadonly();

  /** Every installed module and its state. */
  readonly modules: Signal<readonly ModuleInfo[]> = computed(() => {
    const states = this.states();
    const diagnostics = this.lastDiagnostics();
    const reasons = this.lastReasons();
    return this.known().map((descriptor) => ({
      id: descriptor.id,
      descriptor,
      state: states.get(descriptor.id) ?? 'installed',
      reason: this.order().includes(descriptor.id) ? (reasons.get(descriptor.id) ?? null) : null,
      diagnostics: diagnostics.filter((d) => d.moduleId === descriptor.id),
    }));
  });

  /** The ids the application and user want enabled: defaults plus the user's choices. */
  readonly requested: Signal<ReadonlySet<string>> = computed(() => {
    const { enabled, disabled } = this.overrides();
    const ids = new Set(enabled);
    for (const d of this.known()) {
      if ((d.activation ?? 'regular') === 'regular' && d.enabledByDefault !== false) ids.add(d.id);
    }
    for (const id of disabled) ids.delete(id);
    return ids;
  });

  /** Adds modules to the installed set. A module with the same id is replaced if not enabled. */
  install(...descriptors: readonly ModuleDescriptor[]): void {
    for (const d of descriptors) {
      if (this.active.has(d.id)) {
        throw new Error(
          `Module "${d.id}" is enabled. Disable it before installing another version.`,
        );
      }
    }
    const ids = new Set(descriptors.map((d) => d.id));
    this.known.update((known) => [...known.filter((d) => !ids.has(d.id)), ...descriptors]);
  }

  /** Disables (if needed) and removes modules from the installed set. */
  async uninstall(...ids: readonly string[]): Promise<ModuleChangeResult> {
    const result = await this.apply({ disable: ids }, { persist: false });
    if (result.applied) {
      const removed = new Set(ids);
      this.known.update((known) => known.filter((d) => !removed.has(d.id)));
    }
    return result;
  }

  /** Loads the user's persisted enable and disable choices. Called once at startup. */
  async loadOverrides(): Promise<void> {
    try {
      const stored = (await this.storage.get(NAMESPACE, OVERRIDES_KEY)) as
        Partial<Overrides> | undefined;
      this.overrides.set({
        enabled: Array.isArray(stored?.enabled) ? stored.enabled : [],
        disabled: Array.isArray(stored?.disabled) ? stored.disabled : [],
      });
    } catch (error) {
      this.logger.error('Cannot load the module choices.', error);
    }
  }

  /** Works out what a change would do, without doing it. */
  plan(change: ModuleChange): ModuleChangePlan {
    const { requested } = this.requestedAfter(change);
    const resolution = resolveModules(untracked(this.known), requested);
    const current = untracked(this.order);
    return {
      toEnable: resolution.enabled.filter((id) => !current.includes(id)),
      toDisable: current.filter((id) => !resolution.enabled.includes(id)).reverse(),
      diagnostics: resolution.diagnostics,
      resolution,
    };
  }

  /** Enables modules, and whatever they need. */
  enable(...ids: readonly string[]): Promise<ModuleChangeResult> {
    return this.apply({ enable: ids });
  }

  /** Disables modules, and every module that depends on them. */
  disable(...ids: readonly string[]): Promise<ModuleChangeResult> {
    return this.apply({ disable: ids });
  }

  /** Re-resolves the current choices, e.g. after installing modules. */
  refresh(options?: ApplyOptions): Promise<ModuleChangeResult> {
    return this.apply({}, { ...options, persist: false });
  }

  /** Applies a change: disables, then enables, whatever the plan says. */
  apply(change: ModuleChange, options: ApplyOptions = {}): Promise<ModuleChangeResult> {
    return this.serialize(async () => {
      const plan = this.plan(change);
      if (plan.toDisable.length > 0) {
        for (const guard of this.guards) {
          if (!(await guard(plan.toDisable))) {
            this.logger.info(`Disabling ${plan.toDisable.join(', ')} was vetoed.`);
            return { ...plan, applied: false, failed: [] };
          }
        }
      }
      for (const id of plan.toDisable) await this.deactivate(id);

      for (const id of plan.toEnable) this.setState(id, 'resolved');
      const failed = new Set<string>();
      const activationDiagnostics: ModuleDiagnostic[] = [];
      for (const [i, id] of plan.toEnable.entries()) {
        options.onProgress?.(i, plan.toEnable.length, id);
        const problem = await this.activate(id, failed);
        if (problem) activationDiagnostics.push(problem);
      }
      const enabledNow = new Set(untracked(this.order));
      this.states.update((states) => {
        const next = new Map(states);
        for (const d of untracked(this.known)) {
          if (!enabledNow.has(d.id) && !failed.has(d.id)) next.set(d.id, 'installed');
        }
        return next;
      });

      if (options.persist ?? true) this.remember(change);
      this.lastDiagnostics.set([...plan.diagnostics, ...activationDiagnostics]);
      this.lastReasons.set(plan.resolution.reasons);
      return { ...plan, applied: true, failed: [...failed] };
    });
  }

  /** The state of module `id`, or `null` if it is not installed. Reads signals. */
  state(id: string): ModuleState | null {
    if (!this.known().some((d) => d.id === id)) return null;
    return this.states().get(id) ?? 'installed';
  }

  /** Whether module `id` is enabled. Reads signals. */
  isEnabled(id: string): boolean {
    return this.order().includes(id);
  }

  /** The descriptor of installed module `id`. */
  descriptor(id: string): ModuleDescriptor | null {
    return this.known().find((d) => d.id === id) ?? null;
  }

  /** The context of enabled module `id`. */
  context(id: string): ModuleContext | null {
    return this.active.get(id)?.context ?? null;
  }

  /**
   * The injector to create a registry contribution in: that of the module that contributed its
   * instance. A module that only overrides attributes or the position does not count. Without an
   * instance, it is the last enabled module among the `contributors`, or the platform injector
   * (for example for user-overlay entries).
   */
  injectorFor(
    entry: Pick<ResolvedEntry, 'contributors'> &
      Partial<Pick<ResolvedEntry, 'instanceContributor'>>,
  ): EnvironmentInjector {
    const owner = entry.instanceContributor;
    for (const id of owner ? [owner] : [...entry.contributors].reverse()) {
      const module = this.active.get(id);
      if (module) return module.injector;
    }
    return this.injector;
  }

  /** Adds a guard that is asked before modules are disabled. Returns a function that removes it. */
  addDisableGuard(guard: ModuleDisableGuard): () => void {
    this.guards.add(guard);
    return () => this.guards.delete(guard);
  }

  /** Calls `onShowing` of every enabled module; modules enabled later get it right after `activate`. */
  notifyShowing(): void {
    if (this.showing) return;
    this.showing = true;
    for (const id of untracked(this.order)) {
      const module = this.active.get(id);
      if (module) this.callOnShowing(module);
    }
  }

  /** Asks every enabled module's `canExit`, last enabled first. */
  async canExit(): Promise<boolean> {
    for (const id of [...untracked(this.order)].reverse()) {
      const module = this.active.get(id);
      const canExit = module?.context.descriptor.canExit;
      if (!module || !canExit) continue;
      try {
        const allowed = await runInInjectionContext(module.injector, () => canExit(module.context));
        if (!allowed) {
          this.logger.info(`Module "${id}" vetoed the exit.`);
          return false;
        }
      } catch (error) {
        this.logger.error(`The exit check of module "${id}" failed; ignoring it.`, error);
      }
    }
    return true;
  }

  /** Disables every module, last enabled first, without changing the user's choices. */
  shutdown(): Promise<void> {
    return this.serialize(async () => {
      for (const id of [...untracked(this.order)].reverse()) await this.deactivate(id);
    });
  }

  ngOnDestroy(): void {
    for (const { injector } of this.active.values()) injector.destroy();
    this.active.clear();
  }

  private requestedAfter(change: ModuleChange): { requested: Set<string>; removed: Set<string> } {
    const requested = new Set(untracked(this.requested));
    for (const id of change.enable ?? []) requested.add(id);
    const disabled = new Set(change.disable ?? []);
    const removed = new Set<string>();
    const known = new Map(untracked(this.known).map((d) => [d.id, d]));
    const dependsOnDisabled = (id: string, seen: Set<string>): boolean => {
      if (seen.has(id)) return false;
      seen.add(id);
      return Object.keys(known.get(id)?.dependencies ?? {}).some(
        (dep) => disabled.has(dep) || dependsOnDisabled(dep, seen),
      );
    };
    for (const id of requested) {
      if (disabled.has(id) || dependsOnDisabled(id, new Set())) removed.add(id);
    }
    for (const id of removed) requested.delete(id);
    return { requested, removed };
  }

  private remember(change: ModuleChange): void {
    const { removed } = this.requestedAfter({ disable: change.disable ?? [] });
    const known = untracked(this.known);
    const isDefault = (id: string) => {
      const d = known.find((m) => m.id === id);
      return (
        d !== undefined && (d.activation ?? 'regular') === 'regular' && d.enabledByDefault !== false
      );
    };
    const enable = new Set(change.enable ?? []);
    const { enabled, disabled } = untracked(this.overrides);
    const next: Overrides = {
      enabled: [...new Set([...enabled, ...[...enable].filter((id) => !isDefault(id))])].filter(
        (id) => !removed.has(id),
      ),
      disabled: [...new Set([...disabled, ...[...removed].filter(isDefault)])].filter(
        (id) => !enable.has(id),
      ),
    };
    this.overrides.set(next);
    this.storage.set(NAMESPACE, OVERRIDES_KEY, next).catch((error: unknown) => {
      this.logger.error('Cannot save the module choices.', error);
    });
  }

  /** Enables one module. Returns a diagnostic if it failed. */
  private async activate(id: string, failed: Set<string>): Promise<ModuleDiagnostic | null> {
    const descriptor = untracked(this.known).find((d) => d.id === id);
    if (!descriptor) return null;
    const brokenDependency = Object.keys(descriptor.dependencies ?? {}).find(
      (dep) => failed.has(dep) || !this.active.has(dep),
    );
    if (brokenDependency) {
      failed.add(id);
      this.setState(id, 'failed');
      return failure(
        id,
        `Module "${id}" was not enabled because its dependency "${brokenDependency}" failed to start.`,
      );
    }

    this.setState(id, 'enabling');
    const context = new ActiveModuleContext(
      descriptor,
      this.logService.forSource(id),
      this.preferences.forModule(id),
      this.defaultLookup,
      this.i18n,
    );
    let injector: EnvironmentInjector | null = null;
    try {
      const serviceClasses = (descriptor.services ?? []).flatMap((s) =>
        s.useClass ? [s.useClass] : [],
      );
      injector = createEnvironmentInjector(
        [
          { provide: MODULE_CONTEXT, useValue: context },
          ...serviceClasses,
          ...(descriptor.providers ?? []),
        ],
        this.injector,
        `Module ${id}`,
      );
      context.attach(injector);
      await context.preferences.ready;
      if (descriptor.messages) await this.i18n.addMessages(id, descriptor.messages);
      if (descriptor.services) this.defaultLookup.register(context, descriptor.services);
      if (descriptor.layer) this.registry.addLayer(id, descriptor.layer);
      const module: ActiveModule = { context, injector };
      this.active.set(id, module);
      this.order.update((order) => [...order, id]);
      const activate = descriptor.activate;
      if (activate) await runInInjectionContext(injector, () => activate(context));
      this.setState(id, 'enabled');
      if (this.showing) this.callOnShowing(module);
      return null;
    } catch (error) {
      this.logger.error(`Module "${id}" failed to start.`, error);
      this.removeContributions(id);
      injector?.destroy();
      this.active.delete(id);
      this.order.update((order) => order.filter((m) => m !== id));
      failed.add(id);
      this.setState(id, 'failed');
      return failure(
        id,
        `Module "${id}" failed to start: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async deactivate(id: string): Promise<void> {
    const module = this.active.get(id);
    if (!module) return;
    this.setState(id, 'disabling');
    const deactivate = module.context.descriptor.deactivate;
    try {
      if (deactivate)
        await runInInjectionContext(module.injector, () => deactivate(module.context));
    } catch (error) {
      this.logger.error(`Module "${id}" failed to stop cleanly.`, error);
    }
    this.removeContributions(id);
    module.injector.destroy();
    this.active.delete(id);
    this.order.update((order) => order.filter((m) => m !== id));
    this.setState(id, 'installed');
  }

  private removeContributions(id: string): void {
    this.registry.removeLayer(id);
    this.defaultLookup.unregister(id);
    this.i18n.removeMessages(id);
  }

  private callOnShowing({ context, injector }: ActiveModule): void {
    const onShowing = context.descriptor.onShowing;
    if (!onShowing) return;
    try {
      runInInjectionContext(injector, () => {
        onShowing(context);
      });
    } catch (error) {
      this.logger.error(`onShowing of module "${context.id}" failed.`, error);
    }
  }

  private setState(id: string, state: ModuleState): void {
    this.states.update((states) => new Map(states).set(id, state));
  }

  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }
}

function failure(moduleId: string, message: string): ModuleDiagnostic {
  return { moduleId, severity: 'error', code: 'activation-failed', message };
}

class ActiveModuleContext implements ModuleContext {
  private attachedInjector: EnvironmentInjector | null = null;

  constructor(
    readonly descriptor: ModuleDescriptor,
    readonly logger: Logger,
    readonly preferences: Preferences,
    readonly lookup: Lookup,
    private readonly i18n: I18nService,
  ) {}

  get id(): string {
    return this.descriptor.id;
  }

  get injector(): EnvironmentInjector {
    if (!this.attachedInjector) throw new Error(`Module "${this.id}" has no injector yet.`);
    return this.attachedInjector;
  }

  attach(injector: EnvironmentInjector): void {
    this.attachedInjector = injector;
  }

  messages(): ModuleMessages {
    return {
      text: (key, params) => this.i18n.text(msg(key), params),
      format: (key, params) => this.i18n.format(msg(key), params),
    };
  }
}
