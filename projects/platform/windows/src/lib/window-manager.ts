import {
  ApplicationRef,
  ComponentRef,
  computed,
  createComponent,
  DestroyRef,
  effect,
  inject,
  Injectable,
  Injector,
  Signal,
  signal,
  Type,
  untracked,
} from '@angular/core';
import { CallbackKeys, GlobalActionMap } from '@meridian/actions';
import {
  ContributionRegistry,
  GlobalContext,
  I18nService,
  LogService,
  MessageRef,
  ModuleManager,
  StorageService,
} from '@meridian/core';
import {
  addView,
  Bounds,
  createLayout,
  DockEdge,
  dockView,
  ensureModes,
  floatView,
  inTree,
  minimizeView,
  ModeDefinition,
  modeOf,
  moveView,
  parseLayout,
  removeView,
  selectView,
  setActive,
  setBounds,
  setMaximized,
  setViewPresentation,
  setViewState,
  setVisibleWeights,
  setWeights,
  splitWithView,
  ViewPresentation,
  visibleTree,
  WindowLayout,
} from './layout/layout';
import { modeDefinition, ViewDefinition, viewDefinition, ViewOpener } from './view';
import {
  componentState,
  ViewContext,
  ViewContextImpl,
  ViewHost,
  ViewLifecycle,
} from './view-context';

/** Options for {@link WindowManager.open}. */
export interface OpenViewOptions {
  /** For non-singleton views: which instance (e.g. a document id). A new key opens a new instance. */
  readonly key?: string;
  /** Open in this mode instead of the registered one. */
  readonly mode?: string;
  /** Make it the active view. Default `true`. */
  readonly activate?: boolean;
  /** Move the keyboard focus into it when activating. Default `true`. */
  readonly focus?: boolean;
  /** Passed to the view as `ViewContext.input`. Not persisted. */
  readonly input?: unknown;
}

/** A role (named layout) from the `Windows/Roles` folder. */
export interface RoleDefinition {
  readonly id: string;
  readonly displayName: MessageRef;
  /**
   * Views the role's default layout opens, in this order, so the last one of a mode is in front;
   * otherwise the `openAtStartup` views.
   */
  readonly views: readonly RoleView[] | null;
}

/** A view of a role's default layout: its id, or its id and the mode it opens in there. */
export type RoleView = string | { readonly view: string; readonly mode: string };

/** An open view instance, for presenters (tabs, Quick Search, the Window menu). */
export interface ViewInstance {
  readonly instanceId: string;
  readonly definition: ViewDefinition;
  readonly context: ViewContext;
  readonly mode: string;
}

/** The role used until another is chosen. */
export const DEFAULT_ROLE = 'default';

const NAMESPACE = 'meridian.windows';
const SAVE_DELAY_MS = 300;

interface ViewRuntime {
  readonly context: ViewContextImpl;
  component: ComponentRef<unknown> | null;
  creating: Promise<ComponentRef<unknown> | null> | null;
}

/**
 * The window system: which views are open where, which is active, and how the docking area is
 * laid out. The `WindowManager` of NetBeans.
 *
 * Views are created lazily, the first time they are shown, inside their module's injector, and
 * keep their component while they are moved between modes. The active view's lookup feeds the
 * {@link GlobalContext}. The layout of each role is persisted through the storage service and
 * restored by {@link WindowManager.restore}.
 */
@Injectable()
export class WindowManager implements ViewHost, ViewOpener {
  private readonly registry = inject(ContributionRegistry);
  private readonly modulesManager = inject(ModuleManager);
  private readonly globalContext = inject(GlobalContext);
  private readonly storage = inject(StorageService);
  private readonly i18n = inject(I18nService);
  private readonly logger = inject(LogService).forSource('meridian.windows');
  private readonly appRef = inject(ApplicationRef);

  private readonly state = signal<WindowLayout>(createLayout([]));
  private readonly currentRole = signal(DEFAULT_ROLE);
  private readonly slid = signal<string | null>(null);
  private readonly focusPending = signal<string | null>(null);
  private readonly runtime = new Map<string, ViewRuntime>();
  private readonly revision = signal(0);
  private mru: string[] = [];
  private restored = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private nextKey = 1;

  /** The layout. */
  readonly layout: Signal<WindowLayout> = this.state.asReadonly();
  /** The active role. */
  readonly role: Signal<string> = this.currentRole.asReadonly();
  /** The minimised view that is slid in, if any. */
  readonly slidIn: Signal<string | null> = this.slid.asReadonly();
  /** A view waiting to receive the keyboard focus; the docking area gives it and calls {@link WindowManager.takeFocus}. */
  readonly pendingFocus: Signal<string | null> = this.focusPending.asReadonly();
  /** Changes whenever a view component is created or destroyed, so slots re-attach. */
  readonly components: Signal<number> = this.revision.asReadonly();

  /** Registered views, by id. */
  readonly views: Signal<ReadonlyMap<string, ViewDefinition>> = computed(() => {
    const map = new Map<string, ViewDefinition>();
    for (const entry of this.registry.folder('Windows/Views').entries()) {
      const definition = viewDefinition(entry);
      if (definition) map.set(definition.id, definition);
    }
    return map;
  });

  /** Defined modes. */
  readonly modes: Signal<readonly ModeDefinition[]> = computed(() =>
    this.registry
      .folder('Windows/Modes')
      .entries()
      .flatMap((e) => modeDefinition(e) ?? []),
  );

  /** Defined roles. The default role is always first. */
  readonly roles: Signal<readonly RoleDefinition[]> = computed(() => {
    const defined = this.registry
      .folder('Windows/Roles')
      .entries()
      .map((e) => ({
        id: e.id,
        displayName: (e.attrs['displayName'] as MessageRef | undefined) ?? e.id,
        views: Array.isArray(e.attrs['views']) ? (e.attrs['views'] as RoleView[]) : null,
      }));
    return defined.some((r) => r.id === DEFAULT_ROLE)
      ? defined
      : [{ id: DEFAULT_ROLE, displayName: 'Default', views: null }, ...defined];
  });

  /** The active view instance id. */
  readonly active: Signal<string | null> = computed(() => this.state().active);

  /** The docking tree as shown. */
  readonly visible = computed(() => visibleTree(this.state()));

  /** Instance ids of the views that are visible. */
  readonly showing: Signal<ReadonlySet<string>> = computed(() => {
    const layout = this.state();
    const shown = new Set<string>();
    const tree = this.visible();
    for (const mode of Object.values(layout.modes)) {
      if (!mode.selected) continue;
      if (mode.kind === 'floating') shown.add(mode.selected);
      else if (
        mode.kind !== 'sliding' &&
        tree &&
        inTree(tree, mode.id) &&
        (!layout.maximized || layout.maximized === mode.id)
      ) {
        shown.add(mode.selected);
      }
    }
    const slid = this.slid();
    if (slid && layout.views[slid]) shown.add(slid);
    return shown;
  });

  /** Every open view instance. */
  readonly instances: Signal<readonly ViewInstance[]> = computed(() => {
    const layout = this.state();
    return Object.keys(layout.views).flatMap((instanceId) => {
      const runtime = this.runtime.get(instanceId);
      const mode = modeOf(layout, instanceId);
      return runtime && mode
        ? [{ instanceId, definition: runtime.context.definition, context: runtime.context, mode }]
        : [];
    });
  });

  constructor() {
    const globalActions = inject(GlobalActionMap);
    const removeClose = globalActions.set(CallbackKeys.close, {
      perform: () => {
        const active = this.active();
        if (active) void this.close(active);
      },
      enabled: () => {
        const active = this.active();
        return active !== null && (this.runtime.get(active)?.context.definition.closable ?? false);
      },
    });
    const removeGuard = this.modulesManager.addDisableGuard((ids) => this.closeViewsOf(ids));

    effect(() => {
      this.state();
      this.currentRole();
      if (this.restored)
        untracked(() => {
          this.scheduleSave();
        });
    });
    effect(() => {
      const views = this.views();
      const modes = this.modes();
      if (this.restored)
        untracked(() => {
          this.sync(views, modes);
        });
    });
    this.watchLifecycle();

    inject(DestroyRef).onDestroy(() => {
      removeClose();
      removeGuard();
      if (this.saveTimer !== null) clearTimeout(this.saveTimer);
      for (const runtime of this.runtime.values()) runtime.component?.destroy();
      this.runtime.clear();
    });
  }

  /** Loads the persisted role and layout, or builds the default, and opens the startup views. */
  async restore(): Promise<void> {
    const role = await this.read('role');
    this.currentRole.set(typeof role === 'string' ? role : DEFAULT_ROLE);
    await this.loadRole(this.currentRole());
    this.restored = true;
  }

  /** Writes the layout now instead of after the debounce delay. */
  flush(): Promise<void> {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.restored) this.save();
    return this.saving;
  }

  // -------------------------------------------------------------------------------------------
  // Opening and closing

  /**
   * Opens a view (or, if it is open, shows it). Resolves to the instance id, or `null` if no view
   * is registered as `viewId`.
   */
  open(viewId: string, options: OpenViewOptions = {}): Promise<string | null> {
    const definition = this.views().get(viewId);
    if (!definition) {
      this.logger.warn(`There is no view "${viewId}".`);
      return Promise.resolve(null);
    }
    // An explicit key always means a separate instance, even of a singleton (e.g. a clone).
    const key = options.key ?? (definition.singleton ? null : `new-${String(this.nextKey++)}`);
    const instanceId = key === null ? viewId : `${viewId}:${key}`;
    if (!this.state().views[instanceId]) {
      this.ensureRuntime(instanceId, definition, key, options.input);
      this.update((layout) =>
        addView(
          layout,
          instanceId,
          {
            viewId,
            key,
            ...(layout.closedStates[instanceId] !== undefined
              ? { state: layout.closedStates[instanceId] }
              : {}),
          },
          options.mode ?? definition.mode,
        ),
      );
    }
    if (options.activate ?? true) this.activate(instanceId, options.focus ?? true);
    else this.update((layout) => selectView(layout, instanceId));
    return Promise.resolve(instanceId);
  }

  /** Opens another instance of a cloneable view, with the same input and state. */
  async clone(instanceId: string): Promise<string | null> {
    const runtime = this.runtime.get(instanceId);
    if (!runtime?.context.definition.cloneable) return null;
    const state = this.serialize(instanceId);
    const mode = modeOf(this.state(), instanceId) ?? runtime.context.definition.mode;
    const clone = await this.open(runtime.context.definition.id, {
      key: `clone-${String(this.nextKey++)}`,
      mode,
      input: runtime.context.input,
    });
    if (clone && state !== undefined) this.update((layout) => setViewState(layout, clone, state));
    return clone;
  }

  /**
   * Closes a view after asking its `canClose`. Resolves to whether it closed. `force` skips
   * `canClose` and `closable`.
   */
  async close(instanceId: string, options: { readonly force?: boolean } = {}): Promise<boolean> {
    const runtime = this.runtime.get(instanceId);
    if (!runtime) return false;
    if (!options.force) {
      if (!runtime.context.definition.closable) return false;
      const component = runtime.component?.instance as ViewLifecycle | undefined;
      if (component?.canClose && !(await component.canClose())) return false;
    }
    if (!this.runtime.has(instanceId)) return true;
    const wasActive = this.active() === instanceId;
    const closedState =
      runtime.context.definition.persistence === 'always'
        ? (this.serialize(instanceId) ?? this.state().views[instanceId]?.state)
        : undefined;
    this.destroy(instanceId);
    this.update((layout) => removeView(layout, instanceId, closedState));
    if (this.slid() === instanceId) this.slid.set(null);
    this.mru = this.mru.filter((id) => id !== instanceId);
    if (wasActive) {
      const next = this.mru.find((id) => this.state().views[id]);
      if (next) this.activate(next, true);
    }
    return true;
  }

  /** Closes every view matching `filter` (default: all closable), each asked first. */
  async closeAll(filter: (instance: ViewInstance) => boolean = () => true): Promise<boolean> {
    let all = true;
    for (const instance of this.instances().filter(filter)) {
      if (!(await this.close(instance.instanceId))) all = false;
    }
    return all;
  }

  /** Closes the other views in the same mode. */
  closeOthers(instanceId: string): Promise<boolean> {
    const mode = modeOf(this.state(), instanceId);
    return this.closeAll((i) => i.instanceId !== instanceId && i.mode === mode);
  }

  /** Closes every document (view in an editor mode). */
  closeDocuments(except?: string): Promise<boolean> {
    const layout = this.state();
    return this.closeAll((i) => i.instanceId !== except && layout.modes[i.mode]?.kind === 'editor');
  }

  /** Whether `viewId` (or a specific instance id) is open. Reads signals. */
  isOpen(viewOrInstanceId: string): boolean {
    const views = this.state().views;
    return (
      viewOrInstanceId in views || Object.values(views).some((v) => v.viewId === viewOrInstanceId)
    );
  }

  /** The context of an open view instance. */
  contextOf(instanceId: string): ViewContext | null {
    return this.runtime.get(instanceId)?.context ?? null;
  }

  /**
   * The component state of an open view instance: what its `serializeState()` returns now, or,
   * for a view whose component has not been created since the layout was restored, the state it
   * will be restored with. `undefined` when there is none.
   */
  savedState(instanceId: string): unknown {
    const lifecycle = this.runtime.get(instanceId)?.component?.instance as
      ViewLifecycle | undefined;
    if (!lifecycle) return componentState(this.state().views[instanceId]?.state);
    try {
      return lifecycle.serializeState?.();
    } catch (error) {
      this.logger.error(`Saving the state of "${instanceId}" failed.`, error);
      return undefined;
    }
  }

  /** @internal A part of a view's state changed ({@link ViewContext.persistPart}): save soon. */
  stateChanged(instanceId: string): void {
    if (this.restored && this.state().views[instanceId]) this.scheduleSave();
  }

  // -------------------------------------------------------------------------------------------
  // Activation

  /** Makes a view instance the active one, optionally moving the focus into it. */
  activate(instanceId: string, focus = false): void {
    if (!this.state().views[instanceId]) return;
    const mode = modeOf(this.state(), instanceId);
    const sliding = mode ? this.state().modes[mode]?.kind === 'sliding' : false;
    this.slid.set(sliding ? instanceId : null);
    this.update((layout) => {
      const maximized =
        layout.maximized &&
        mode !== layout.maximized &&
        !sliding &&
        layout.modes[mode ?? '']?.kind !== 'floating';
      return setActive(maximized ? setMaximized(layout, null) : layout, instanceId);
    });
    this.mru = [instanceId, ...this.mru.filter((id) => id !== instanceId)];
    if (focus) this.focusPending.set(instanceId);
  }

  /** Claims the pending focus request for `instanceId`. Resolves to whether there was one. */
  takeFocus(instanceId: string): boolean {
    if (untracked(this.focusPending) !== instanceId) return false;
    this.focusPending.set(null);
    return true;
  }

  /** Selects a view instance's tab without activating it. */
  select(instanceId: string): void {
    this.update((layout) => selectView(layout, instanceId));
  }

  /** Activates the next (or previous) view, in docking-area order. */
  cycle(direction: 1 | -1): void {
    const order = this.instancesInOrder();
    if (order.length === 0) return;
    const index = order.indexOf(this.active() ?? '');
    const next = order[(index + direction + order.length) % order.length];
    if (next) this.activate(next, true);
  }

  /**
   * Slides a minimised view in, activating and focusing it, or the slid-in view out with `null`.
   * With `activate: false` it only shows the view, as when the pointer rests on its button.
   */
  slide(instanceId: string | null, options: { readonly activate?: boolean } = {}): void {
    if (instanceId === null) {
      this.slid.set(null);
      return;
    }
    if (options.activate ?? true) {
      this.activate(instanceId, true);
      return;
    }
    // Shown without activating, as when the pointer rests on its button.
    const mode = modeOf(this.state(), instanceId);
    if (mode && this.state().modes[mode]?.kind === 'sliding') this.slid.set(instanceId);
  }

  // -------------------------------------------------------------------------------------------
  // Docking

  move(instanceId: string, modeId: string, index?: number): void {
    this.update((layout) => moveView(layout, instanceId, modeId, index));
    this.afterDocking(instanceId);
  }

  /** Splits `targetModeId` on `edge` and puts the view in the new half. */
  split(instanceId: string, targetModeId: string, edge: DockEdge): void {
    this.update((layout) => splitWithView(layout, instanceId, targetModeId, edge));
    this.afterDocking(instanceId);
  }

  minimize(instanceId: string): void {
    this.update((layout) => minimizeView(layout, instanceId));
    if (this.slid() === instanceId) this.slid.set(null);
  }

  float(instanceId: string, bounds: Bounds = { x: 80, y: 60, width: 420, height: 300 }): void {
    this.update((layout) => floatView(layout, instanceId, bounds));
    this.afterDocking(instanceId);
  }

  dock(instanceId: string): void {
    this.update((layout) => dockView(layout, instanceId));
    if (this.slid() === instanceId) this.slid.set(null);
    this.afterDocking(instanceId);
  }

  setBounds(modeId: string, bounds: Bounds): void {
    this.update((layout) => setBounds(layout, modeId, bounds));
  }

  setWeights(splitId: string, weights: readonly number[]): void {
    this.update((layout) => setWeights(layout, splitId, weights));
  }

  /** Resizes the visible children (by node id) of a split, as a splitter does. */
  resize(splitId: string, childIds: readonly string[], weights: readonly number[]): void {
    this.update((layout) => setVisibleWeights(layout, splitId, childIds, weights));
  }

  /** Maximises `modeId` (default: the active view's mode), or restores it if it is maximised. */
  toggleMaximize(modeId?: string): void {
    const layout = this.state();
    const target = modeId ?? (layout.active ? modeOf(layout, layout.active) : null);
    if (!target) return;
    this.update((l) => setMaximized(l, l.maximized === target ? null : target));
  }

  // -------------------------------------------------------------------------------------------
  // Groups and roles

  /** Opens the views of a window group (`Windows/Groups/<id>`). */
  async openGroup(groupId: string): Promise<void> {
    for (const entry of this.registry.folder(`Windows/Groups/${groupId}`).entries()) {
      if (entry.attrs['open'] === false || this.isOpen(entry.id)) continue;
      const instanceId = await this.open(entry.id, { activate: false });
      if (instanceId) {
        this.update((layout) => {
          const view = layout.views[instanceId];
          return view
            ? {
                ...layout,
                views: { ...layout.views, [instanceId]: { ...view, openedByGroup: groupId } },
              }
            : layout;
        });
      }
    }
  }

  /** Closes the views a window group opened (each asked first). */
  closeGroup(groupId: string): Promise<boolean> {
    const layout = this.state();
    return this.closeAll((i) => layout.views[i.instanceId]?.openedByGroup === groupId);
  }

  /** Switches to another role: saves this role's layout and shows the other's. */
  async setRole(roleId: string): Promise<void> {
    if (roleId === this.currentRole()) return;
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.save();
    await this.saving;
    this.closeAllForRoleChange();
    this.currentRole.set(roleId);
    await this.loadRole(roleId);
  }

  /**
   * "Reset Windows": the default layout of the current role. Open documents stay open; other views
   * close (keeping their state if they persist it).
   */
  async reset(): Promise<void> {
    // Documents are views registered for an editor mode, wherever they are now.
    const editorModes = new Set(
      this.modes()
        .filter((m) => m.kind === 'editor')
        .map((m) => m.id),
    );
    const documents = this.instances().filter((i) => editorModes.has(i.definition.mode));
    for (const instance of this.instances()) {
      if (!documents.includes(instance)) await this.close(instance.instanceId, { force: true });
    }
    let layout = this.defaultLayout(this.currentRole());
    for (const doc of documents) {
      const view = this.state().views[doc.instanceId];
      if (view) layout = addView(layout, doc.instanceId, view, doc.definition.mode);
    }
    for (const id of Object.keys(layout.views)) {
      const definition = this.views().get(layout.views[id]?.viewId ?? '');
      if (definition && !this.runtime.has(id))
        this.ensureRuntime(id, definition, layout.views[id]?.key ?? null, undefined);
    }
    this.slid.set(null);
    this.replace(layout);
  }

  // -------------------------------------------------------------------------------------------
  // Rendering (used by the docking area)

  /**
   * The component of a view instance, created on first use. Components belong to the application
   * (not to the mode showing them), so a slot that disappears never destroys one; the
   * {@link ViewSlot} directive moves its element between slots. Resolves to `null` if the view
   * cannot be loaded or was closed meanwhile.
   */
  async componentFor(instanceId: string): Promise<ComponentRef<unknown> | null> {
    const runtime = this.runtime.get(instanceId);
    if (!runtime) return null;
    runtime.creating ??= this.create(instanceId, runtime);
    const component = await runtime.creating;
    if (!component || component.hostView.destroyed || this.runtime.get(instanceId) !== runtime)
      return null;
    return component;
  }

  // -------------------------------------------------------------------------------------------
  // Internals

  private ensureRuntime(
    instanceId: string,
    definition: ViewDefinition,
    key: string | null,
    input: unknown,
  ): ViewRuntime {
    let runtime = this.runtime.get(instanceId);
    if (!runtime) {
      const context = new ViewContextImpl(
        instanceId,
        definition,
        key,
        input,
        this.i18n,
        this,
        this.active,
        this.showing,
      );
      runtime = { context, component: null, creating: null };
      this.runtime.set(instanceId, runtime);
    }
    return runtime;
  }

  private async create(
    instanceId: string,
    runtime: ViewRuntime,
  ): Promise<ComponentRef<unknown> | null> {
    const definition = runtime.context.definition;
    let type: unknown;
    try {
      type = await definition.entry.instance();
    } catch (error) {
      this.logger.error(`Cannot load view "${definition.id}".`, error);
      return null;
    }
    if (typeof type !== 'function') {
      this.logger.error(`View "${definition.id}" did not produce a component.`);
      return null;
    }
    if (this.runtime.get(instanceId) !== runtime) return null;
    const environmentInjector = this.modulesManager.injectorFor(definition.entry);
    const elementInjector = Injector.create({
      providers: [{ provide: ViewContext, useValue: runtime.context }],
      parent: environmentInjector,
      name: `View ${instanceId}`,
    });
    // Part states must be ready before the component and its children ask for them.
    const state = runtime.context.unpackState(this.state().views[instanceId]?.state);
    const component = createComponent(type as Type<unknown>, {
      environmentInjector,
      elementInjector,
    });
    // Change detection comes from the application, wherever the element is shown.
    this.appRef.attachView(component.hostView);
    runtime.component = component;
    this.revision.update((n) => n + 1);
    const lifecycle = component.instance as ViewLifecycle;
    this.hook(definition.id, () => {
      if (state !== undefined) lifecycle.restoreState?.(state);
      lifecycle.onViewOpened?.();
      if (this.showing().has(instanceId)) lifecycle.onViewShowing?.();
      if (this.active() === instanceId) lifecycle.onViewActivated?.();
    });
    return component;
  }

  private destroy(instanceId: string): void {
    const runtime = this.runtime.get(instanceId);
    if (!runtime) return;
    const component = runtime.component;
    if (component) {
      const lifecycle = component.instance as ViewLifecycle;
      this.hook(runtime.context.viewId, () => {
        if (this.active() === instanceId) lifecycle.onViewDeactivated?.();
        if (this.showing().has(instanceId)) lifecycle.onViewHidden?.();
        lifecycle.onViewClosed?.();
      });
      component.destroy();
      this.revision.update((n) => n + 1);
    }
    this.runtime.delete(instanceId);
  }

  /** Changes the layout, keeping the global context on the active view. */
  private update(change: (layout: WindowLayout) => WindowLayout): void {
    this.replace(change(this.state()));
  }

  private replace(layout: WindowLayout): void {
    const before = this.state().active;
    this.state.set(layout);
    if (layout.active !== before) this.syncGlobalContext();
  }

  private syncGlobalContext(): void {
    const active = this.state().active;
    this.globalContext.setActiveLookup(
      (active ? this.runtime.get(active)?.context.lookup : null) ?? null,
    );
  }

  /** Calls lifecycle hooks as views are shown, hidden, activated and deactivated. */
  private watchLifecycle(): void {
    let showing: ReadonlySet<string> = new Set();
    let active: string | null = null;
    effect(() => {
      const nowShowing = this.showing();
      const nowActive = this.active();
      untracked(() => {
        const call = (
          instanceId: string,
          hook: 'onViewShowing' | 'onViewHidden' | 'onViewActivated' | 'onViewDeactivated',
        ) => {
          const runtime = this.runtime.get(instanceId);
          const lifecycle = runtime?.component?.instance as ViewLifecycle | undefined;
          if (runtime && lifecycle?.[hook])
            this.hook(runtime.context.viewId, () => {
              lifecycle[hook]?.();
            });
        };
        if (active !== nowActive) {
          if (active) call(active, 'onViewDeactivated');
          if (nowActive) call(nowActive, 'onViewActivated');
        }
        for (const id of showing) if (!nowShowing.has(id)) call(id, 'onViewHidden');
        for (const id of nowShowing) if (!showing.has(id)) call(id, 'onViewShowing');
        showing = nowShowing;
        active = nowActive;
      });
    });
  }

  private hook(viewId: string, run: () => void): void {
    try {
      run();
    } catch (error) {
      this.logger.error(`A lifecycle hook of view "${viewId}" failed.`, error);
    }
  }

  private serialize(instanceId: string): unknown {
    const runtime = this.runtime.get(instanceId);
    const lifecycle = runtime?.component?.instance as ViewLifecycle | undefined;
    if (!runtime || !lifecycle) return undefined;
    try {
      return runtime.context.packState(lifecycle.serializeState?.());
    } catch (error) {
      this.logger.error(`Saving the state of "${instanceId}" failed.`, error);
      return undefined;
    }
  }

  private afterDocking(instanceId: string): void {
    if (this.state().views[instanceId]) this.activate(instanceId, true);
  }

  /** Instance ids in docking-area order: tree modes left to right, then floating, then sliding. */
  private instancesInOrder(): string[] {
    const layout = this.state();
    const treeModes: string[] = [];
    const walk = (node: WindowLayout['root']) => {
      if (node.kind === 'mode') treeModes.push(node.id);
      else node.children.forEach(walk);
    };
    walk(layout.root);
    const rank = (id: string) => {
      const kind = layout.modes[id]?.kind;
      return kind === 'floating' ? 1 : kind === 'sliding' ? 2 : 0;
    };
    const ordered = [
      ...treeModes,
      ...Object.keys(layout.modes).filter((id) => !treeModes.includes(id)),
    ].sort((a, b) => rank(a) - rank(b));
    return ordered.flatMap((id) => layout.modes[id]?.views ?? []);
  }

  /** Brings the layout in line with registered views and modes after modules change. */
  private sync(views: ReadonlyMap<string, ViewDefinition>, modes: readonly ModeDefinition[]): void {
    for (const [instanceId, view] of Object.entries(this.state().views)) {
      if (!views.has(view.viewId)) {
        this.destroy(instanceId);
        this.update((layout) => removeView(layout, instanceId));
      }
    }
    this.update((layout) => ensureModes(layout, modes));
    for (const definition of views.values()) {
      if (definition.openAtStartup && !this.state().known.includes(definition.id)) {
        void this.open(definition.id, { activate: false });
      }
    }
  }

  private async closeViewsOf(moduleIds: readonly string[]): Promise<boolean> {
    const affected = this.instances().filter((i) =>
      i.definition.entry.contributors.some((c) => moduleIds.includes(c)),
    );
    for (const instance of affected) {
      const lifecycle = this.runtime.get(instance.instanceId)?.component?.instance as
        ViewLifecycle | undefined;
      if (lifecycle?.canClose && !(await lifecycle.canClose())) return false;
    }
    for (const instance of affected) await this.close(instance.instanceId, { force: true });
    return true;
  }

  private defaultLayout(roleId: string): WindowLayout {
    let layout = createLayout(this.modes());
    const role = this.roles().find((r) => r.id === roleId);
    const views: readonly RoleView[] =
      role?.views ?? [...this.views().values()].filter((v) => v.openAtStartup).map((v) => v.id);
    for (const item of views) {
      const { view, mode } = typeof item === 'string' ? { view: item, mode: null } : item;
      const definition = this.views().get(view);
      if (definition)
        layout = addView(
          layout,
          definition.id,
          { viewId: definition.id, key: null },
          mode ?? definition.mode,
        );
    }
    for (const definition of this.views().values()) {
      if (definition.openAtStartup && !layout.known.includes(definition.id))
        layout = { ...layout, known: [...layout.known, definition.id] };
    }
    return layout;
  }

  private async loadRole(roleId: string): Promise<void> {
    const stored = parseLayout(await this.read(`layout:${roleId}`));
    let layout = stored ? ensureModes(stored, this.modes()) : this.defaultLayout(roleId);
    for (const [instanceId, view] of Object.entries(layout.views)) {
      const definition = this.views().get(view.viewId);
      if (definition) {
        const runtime = this.ensureRuntime(instanceId, definition, view.key, undefined);
        showPresentation(runtime.context, view.presentation);
      } else {
        layout = removeView(layout, instanceId);
      }
    }
    this.slid.set(null);
    this.mru = layout.active ? [layout.active] : [];
    this.replace(layout);
    for (const definition of this.views().values()) {
      if (definition.openAtStartup && !layout.known.includes(definition.id))
        await this.open(definition.id, { activate: false });
    }
  }

  private closeAllForRoleChange(): void {
    for (const instanceId of [...this.runtime.keys()]) this.destroy(instanceId);
    this.slid.set(null);
    this.mru = [];
  }

  private scheduleSave(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.save();
    }, SAVE_DELAY_MS);
  }

  private save(): void {
    const role = this.currentRole();
    let layout = this.state();
    for (const [instanceId, view] of Object.entries(layout.views)) {
      const definition = this.views().get(view.viewId);
      if (definition?.persistence === 'never') {
        layout = removeView(layout, instanceId);
        continue;
      }
      const state = this.serialize(instanceId);
      if (state !== undefined) layout = setViewState(layout, instanceId, state);
      const context = this.runtime.get(instanceId)?.context;
      if (context) layout = setViewPresentation(layout, instanceId, this.presentationOf(context));
    }
    const data = layout;
    this.saving = this.saving
      .then(() =>
        Promise.all([
          this.storage.set(NAMESPACE, `layout:${role}`, data),
          this.storage.set(NAMESPACE, 'role', role),
        ]),
      )
      .then(() => undefined)
      .catch((error: unknown) => {
        this.logger.error('Cannot save the window layout.', error);
      });
  }

  /** What a view's tab shows where it differs from the view's definition. */
  private presentationOf(context: ViewContextImpl): ViewPresentation | undefined {
    const definition = context.definition;
    const displayName = untracked(context.displayName);
    const tooltip = untracked(context.tooltip);
    const icon = untracked(context.icon);
    const defaultTooltip = definition.tooltip ? this.i18n.format(definition.tooltip) : '';
    const presentation: ViewPresentation = {
      ...(displayName !== this.i18n.format(definition.displayName) ? { displayName } : {}),
      ...(tooltip !== defaultTooltip ? { tooltip } : {}),
      ...(icon !== definition.icon ? { icon } : {}),
    };
    return Object.keys(presentation).length > 0 ? presentation : undefined;
  }

  private async read(key: string): Promise<unknown> {
    try {
      return await this.storage.get(NAMESPACE, key);
    } catch (error) {
      this.logger.error('Cannot load the window layout.', error);
      return undefined;
    }
  }
}

/** Shows a stored presentation in a restored view's tab, ignoring anything malformed. */
function showPresentation(context: ViewContextImpl, presentation: unknown): void {
  if (typeof presentation !== 'object' || presentation === null) return;
  const { displayName, tooltip, icon } = presentation as Record<string, unknown>;
  if (typeof displayName === 'string') context.displayName.set(displayName);
  if (typeof tooltip === 'string') context.tooltip.set(tooltip);
  if (typeof icon === 'string' || icon === null) context.icon.set(icon);
}
