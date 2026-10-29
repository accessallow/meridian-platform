import {
  computed,
  EnvironmentInjector,
  ErrorHandler,
  inject,
  Injectable,
  runInInjectionContext,
  Signal,
  signal,
  untracked,
} from '@angular/core';
import {
  ContributionRegistry,
  GlobalContext,
  I18nService,
  LogService,
  ModuleManager,
  ResolvedEntry,
} from '@meridian/core';
import {
  ActionDefinition,
  ActionEnvironment,
  CallbackAction,
  ContextAction,
  isActionDefinition,
} from './action';
import { ActionHandler, ActionMap, GlobalActionMap } from './action-map';

/** The live state of one action, for presenters. */
export interface ActionState {
  readonly action: ActionDefinition;
  readonly enabled: Signal<boolean>;
  /** `true`/`false` for toggle actions, `null` otherwise. */
  readonly checked: Signal<boolean | null>;
  /** The label, formatted, still containing a `&` mnemonic marker if it has one. */
  readonly displayName: Signal<string>;
  readonly description: Signal<string>;
}

/** An action found in the registry. */
export interface RegisteredAction {
  readonly entry: ResolvedEntry;
  readonly action: ActionDefinition;
}

/**
 * The action registry: every action in the `Actions/<category>` folders, with live state.
 *
 * Context-aware actions are enabled through computed signals over the {@link GlobalContext}, so
 * nothing needs listeners. Callback actions are enabled while the active view's {@link ActionMap},
 * or the {@link GlobalActionMap}, has a handler for their key.
 */
@Injectable()
export class ActionService {
  private readonly registry = inject(ContributionRegistry);
  private readonly globalContext = inject(GlobalContext);
  private readonly globalActions = inject(GlobalActionMap);
  private readonly i18n = inject(I18nService);
  private readonly modules = inject(ModuleManager);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly rootInjector = inject(EnvironmentInjector);
  private readonly log = inject(LogService);
  private readonly logger = this.log.forSource('meridian.actions');
  private readonly loads = signal(0);
  private readonly states = new WeakMap<ActionDefinition, ActionState>();
  private readonly reported = new Set<string>();

  /** Every registered action, by category folder order. */
  readonly actions: Signal<readonly RegisteredAction[]> = computed(() => {
    this.loads();
    const found: RegisteredAction[] = [];
    for (const category of this.registry.folder('Actions').subfolders()) {
      for (const entry of this.registry.folder(`Actions/${category}`).entries()) {
        const action = this.definitionOf(entry);
        if (action) found.push({ entry, action });
      }
    }
    return found;
  });

  /** The action registered as `id`, or `null`. Reads signals. */
  find(id: string): RegisteredAction | null {
    return this.actions().find((a) => a.action.id === id) ?? null;
  }

  /**
   * The action an entry contributes, following links: an `Actions` entry or a menu or toolbar
   * reference to one. `null` for anything else. Reads signals.
   */
  definitionOf(entry: ResolvedEntry): ActionDefinition | null {
    if (!entry.hasInstance) return null;
    this.loads();
    let instance = entry.loadedInstance();
    if (instance === undefined) {
      untracked(() => entry.instance()).then(
        () => {
          this.loads.update((n) => n + 1);
        },
        () => undefined,
      );
      instance = entry.loadedInstance();
    }
    return isActionDefinition(instance) ? instance : null;
  }

  /** The live state of `action`. Cached per action. */
  state(action: ActionDefinition): ActionState {
    let state = this.states.get(action);
    if (!state) {
      state = {
        action,
        enabled: computed(() => this.isEnabled(action)),
        checked:
          action.kind === 'context' && action.checked
            ? computed(() => this.isChecked(action))
            : signal(null).asReadonly(),
        displayName: this.i18n.text(action.displayName),
        description: this.i18n.text(action.description ?? ''),
      };
      this.states.set(action, state);
    }
    return state;
  }

  /**
   * Performs an action (or the action registered as `id`) if it is enabled. Resolves to whether
   * it ran. Failures go to Angular's `ErrorHandler`, which the shell reports to the user.
   */
  async perform(action: ActionDefinition | string): Promise<boolean> {
    const definition =
      typeof action === 'string' ? untracked(() => this.find(action)?.action) : action;
    if (!definition) {
      this.logger.warn(`There is no action "${typeof action === 'string' ? action : action.id}".`);
      return false;
    }
    if (!untracked(this.state(definition).enabled)) return false;
    try {
      if (definition.kind === 'callback') {
        await untracked(() => this.handlerFor(definition.key))?.perform();
      } else {
        const context = untracked(() => this.contextOf(definition)) ?? [];
        const injector = this.injectorFor(definition);
        const env: ActionEnvironment = {
          injector,
          context: this.globalContext.lookup,
          logger: this.log.forSource(definition.id),
        };
        await runInInjectionContext(injector, () => definition.perform(context, env));
      }
      return true;
    } catch (error) {
      this.errorHandler.handleError(error);
      return false;
    }
  }

  /** The handler for a callback key: the active view's, else the global one. Reads signals. */
  handlerFor(key: string): ActionHandler | null {
    return this.globalContext.lookup.lookup(ActionMap)?.get(key) ?? this.globalActions.get(key);
  }

  private isEnabled(action: ActionDefinition): boolean {
    if (action.kind === 'callback') return this.isCallbackEnabled(action);
    const context = this.contextOf(action);
    if (context === null) return false;
    return this.guard(action, 'enabledWhen', () => action.enabledWhen?.(context) ?? true);
  }

  private isCallbackEnabled(action: CallbackAction): boolean {
    const handler = this.handlerFor(action.key);
    return handler !== null && this.guard(action, 'enabled', () => handler.enabled?.() ?? true);
  }

  private isChecked(action: ContextAction): boolean {
    return this.guard(
      action,
      'checked',
      () => action.checked?.(this.contextOf(action) ?? []) ?? false,
    );
  }

  /** The matching context objects, or `null` if their number does not suit the action. */
  private contextOf(action: ContextAction): readonly unknown[] | null {
    if (!action.context) return [];
    const items = this.globalContext.lookup.lookupAll(action.context.key);
    switch (action.context.cardinality ?? 'one') {
      case 'one':
        return items.length === 1 ? items : null;
      case 'many':
        return items.length > 0 ? items : null;
      case 'any':
        return items;
    }
  }

  /**
   * Runs an action's predicate in the action's module injection context, so it can `inject()`.
   * A throwing predicate counts as `false` and is logged once.
   */
  private guard(action: ActionDefinition, what: string, predicate: () => boolean): boolean {
    try {
      return runInInjectionContext(this.injectorFor(action), predicate);
    } catch (error) {
      const id = `${action.id}|${what}`;
      if (!this.reported.has(id)) {
        this.reported.add(id);
        this.logger.error(`The ${what} check of action "${action.id}" failed.`, error);
      }
      return false;
    }
  }

  /** The injector of the module that contributed `action`, or the platform injector. */
  injectorFor(action: ActionDefinition): EnvironmentInjector {
    const registered = untracked(() => this.find(action.id));
    return registered ? this.modules.injectorFor(registered.entry) : this.rootInjector;
  }
}
