import { computed, linkedSignal, Signal, signal, WritableSignal } from '@angular/core';
import { ActionMap, CallbackKeys } from '@meridian/actions';
import {
  AbstractLookup,
  I18nService,
  InstanceContent,
  Lookup,
  isCapabilityToken,
  isLookupProvider,
  LookupBase,
  LookupKey,
  Lookups,
  ProxyLookup,
} from '@meridian/core';
import { ViewDefinition } from './view';

/**
 * Undo and redo for a view. The global Undo and Redo actions call the active view's. The
 * `UndoRedoManager` of `@meridian/resources` (Phase 6) implements it.
 */
export interface UndoRedo {
  /** Reads signals to stay live. */
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): void;
  redo(): void;
}

/**
 * Optional hooks a view component can implement. The window manager calls them on the component
 * instance (the TopComponent lifecycle).
 */
export interface ViewLifecycle {
  /** The view was opened in the window system (its component was created). */
  onViewOpened?(): void;
  onViewClosed?(): void;
  /** The view became visible: selected in a visible mode. */
  onViewShowing?(): void;
  onViewHidden?(): void;
  onViewActivated?(): void;
  onViewDeactivated?(): void;
  /** Asked before the view closes, e.g. "Save changes?". `false` keeps it open. */
  canClose?(): boolean | Promise<boolean>;
  /** State to restore next time, for example a scroll position. Structured-cloneable. */
  serializeState?(): unknown;
  restoreState?(state: unknown): void;
}

/** A part of a view that keeps its own state with the layout (see {@link ViewContext.persistPart}). */
export interface ViewStatePart {
  /** The part's state. Structured-cloneable. */
  save(): unknown;
  restore(state: unknown): void;
}

/** What {@link ViewContext.persistPart} returns. */
export interface ViewStatePartHandle {
  /** Tells the window system that the part's state changed, so the layout is saved soon. */
  changed(): void;
  /** Stops asking the part. Its last state is kept for a part that registers under the key again. */
  dispose(): void;
}

/** What the window manager does for a view context. */
export interface ViewHost {
  activate(instanceId: string, focus: boolean): void;
  close(instanceId: string): Promise<boolean>;
  /** A part of the view's state changed. */
  stateChanged(instanceId: string): void;
}

/** Marks a stored view state that holds part states next to the component's own. */
const PARTS = 'meridian.viewParts';

interface PackedState {
  readonly [PARTS]: 1;
  readonly view?: unknown;
  readonly parts: Readonly<Record<string, unknown>>;
}

/** @internal The component's own part of a stored view state. */
export function componentState(state: unknown): unknown {
  return isPacked(state) ? state.view : state;
}

function isPacked(state: unknown): state is PackedState {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Partial<PackedState>)[PARTS] === 1 &&
    typeof (state as Partial<PackedState>).parts === 'object'
  );
}

/**
 * The view's handle on the window system: the TopComponent API. Inject it in a view component.
 *
 * The view's lookup (which feeds the global context while the view is active) merges, in order:
 * the lookup set with {@link ViewContext.setLookup} (by default one over
 * {@link ViewContext.lookupContent}), the activated nodes, and the view's {@link ActionMap}.
 */
export abstract class ViewContext {
  abstract readonly instanceId: string;
  abstract readonly viewId: string;
  /** For non-singleton views: the key the instance was opened with (e.g. a document id). */
  abstract readonly key: string | null;
  /** Whatever the opener passed (e.g. the document to edit). Not persisted. */
  abstract readonly input: unknown;
  /** The tab title. Starts as the registered display name. */
  abstract readonly displayName: WritableSignal<string>;
  /**
   * A title shown instead of `displayName` when set, for example with a status suffix. It is
   * rendered as text, never as HTML.
   */
  abstract readonly htmlDisplayName: WritableSignal<string | null>;
  abstract readonly icon: WritableSignal<string | null>;
  abstract readonly tooltip: WritableSignal<string>;
  /** Shows the modified marker on the tab. */
  abstract readonly dirty: WritableSignal<boolean>;
  /** Objects the view contributes to its lookup. */
  abstract readonly lookupContent: InstanceContent;
  /** The view's merged lookup. */
  abstract readonly lookup: Lookup;
  /** Handlers for callback actions (Copy, Delete…) while the view is active. */
  abstract readonly actionMap: ActionMap;
  abstract readonly undoRedo: WritableSignal<UndoRedo | null>;
  /**
   * The selected nodes (`activatedNodes`). They join the view's lookup, together with the lookup
   * of each one that is a `LookupProvider` (every node is).
   */
  abstract readonly activatedNodes: WritableSignal<readonly object[]>;
  /** Whether this view is the active one. */
  abstract readonly active: Signal<boolean>;
  /** Whether this view is visible. */
  abstract readonly showing: Signal<boolean>;
  /** Replaces the view's own lookup (by default, one over `lookupContent`). */
  abstract setLookup(lookup: Lookup | null): void;
  /** Makes this the active view and focuses it. */
  abstract requestActive(): void;
  /** Closes the view, asking `canClose` first. Resolves to whether it closed. */
  abstract close(): Promise<boolean>;
  /**
   * Keeps the state of a part of the view, such as a tree's expanded nodes, with the window
   * layout, next to the component's own `serializeState()`. `restore` runs at once with the
   * state last saved under `key`, if there is one. Keys must be unique within the view.
   */
  abstract persistPart(key: string, part: ViewStatePart): ViewStatePartHandle;
}

/** @internal The window manager's implementation. */
export class ViewContextImpl extends ViewContext {
  readonly displayName: WritableSignal<string>;
  readonly htmlDisplayName = signal<string | null>(null);
  readonly icon: WritableSignal<string | null>;
  readonly tooltip: WritableSignal<string>;
  readonly dirty = signal(false);
  readonly lookupContent = new InstanceContent();
  readonly actionMap = new ActionMap();
  readonly undoRedo = signal<UndoRedo | null>(null);
  readonly activatedNodes = signal<readonly object[]>([]);
  readonly lookup: Lookup;
  readonly active: Signal<boolean>;
  readonly showing: Signal<boolean>;
  private readonly own = new ProxyLookup();
  private readonly defaultLookup = new AbstractLookup(this.lookupContent);
  private readonly parts = new Map<string, ViewStatePart>();
  /** Part states from the stored layout, updated as live parts go away. */
  private savedParts: Record<string, unknown> = {};

  constructor(
    readonly instanceId: string,
    readonly definition: ViewDefinition,
    readonly key: string | null,
    readonly input: unknown,
    i18n: I18nService,
    private readonly host: ViewHost,
    activeId: Signal<string | null>,
    showingIds: Signal<ReadonlySet<string>>,
  ) {
    super();
    this.displayName = linkedSignal(() => i18n.format(definition.displayName));
    this.icon = linkedSignal(() => definition.icon);
    this.tooltip = linkedSignal(() => (definition.tooltip ? i18n.format(definition.tooltip) : ''));
    this.active = computed(() => activeId() === instanceId);
    this.showing = computed(() => showingIds().has(instanceId));
    this.own.setLookups(this.defaultLookup);
    this.lookup = new ProxyLookup(
      this.own,
      new SignalLookup(this.activatedNodes),
      Lookups.fixed(this.actionMap),
    );
    this.actionMap.set(CallbackKeys.undo, {
      perform: () => this.undoRedo()?.undo(),
      enabled: () => this.undoRedo()?.canUndo() ?? false,
    });
    this.actionMap.set(CallbackKeys.redo, {
      perform: () => this.undoRedo()?.redo(),
      enabled: () => this.undoRedo()?.canRedo() ?? false,
    });
  }

  get viewId(): string {
    return this.definition.id;
  }

  setLookup(lookup: Lookup | null): void {
    this.own.setLookups(lookup ?? this.defaultLookup);
  }

  requestActive(): void {
    this.host.activate(this.instanceId, true);
  }

  close(): Promise<boolean> {
    return this.host.close(this.instanceId);
  }

  persistPart(key: string, part: ViewStatePart): ViewStatePartHandle {
    this.parts.set(key, part);
    if (key in this.savedParts) part.restore(this.savedParts[key]);
    return {
      changed: () => {
        if (this.parts.get(key) === part) this.host.stateChanged(this.instanceId);
      },
      dispose: () => {
        if (this.parts.get(key) !== part) return;
        this.savedParts[key] = part.save();
        this.parts.delete(key);
      },
    };
  }

  /**
   * @internal Takes a stored state apart before the component is created: keeps the part states
   * and returns the component's own, for `restoreState()`.
   */
  unpackState(state: unknown): unknown {
    if (!isPacked(state)) return state;
    this.savedParts = { ...state.parts };
    return state.view;
  }

  /** @internal The state to store: the component's own, with the part states if there are any. */
  packState(view: unknown): unknown {
    const parts: Record<string, unknown> = { ...this.savedParts };
    for (const [key, part] of this.parts) parts[key] = part.save();
    if (Object.keys(parts).length === 0) return view;
    return { [PARTS]: 1, ...(view === undefined ? {} : { view }), parts };
  }
}

/**
 * A lookup over a signal of objects (matched by class) and the lookups of those that are lookup
 * providers. Each object comes before the contents of its own lookup.
 */
class SignalLookup extends LookupBase {
  constructor(private readonly objects: Signal<readonly object[]>) {
    super();
  }

  lookupAll<T>(key: LookupKey<T>): readonly T[] {
    const found = new Set<T>();
    for (const object of this.objects()) {
      if (!isCapabilityToken(key) && object instanceof key) found.add(object);
      if (isLookupProvider(object)) {
        for (const item of object.lookup.lookupAll(key)) found.add(item);
      }
    }
    return [...found];
  }
}
