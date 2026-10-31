/**
 * The window layout model: plain, immutable, serialisable data and pure operations on it.
 *
 * The docking area is a tree of {@link SplitNode}s (children side by side or stacked, with
 * weights) whose leaves are {@link ModeNode}s. A mode is a tabbed stack of view instances. Sliding
 * sides (minimised views) and floating windows are modes outside the tree. Every operation returns
 * a new layout and leaves its input untouched.
 */

/** `horizontal`: children side by side, left to right. `vertical`: stacked, top to bottom. */
export type Orientation = 'horizontal' | 'vertical';

/** An edge of a mode, for splitting it or docking next to it. */
export type DockEdge = 'left' | 'right' | 'top' | 'bottom';

/** Where a defined mode goes in the default layout. */
export type ModeArea = 'left' | 'right' | 'top' | 'bottom' | 'center';

/** `editor` modes hold documents; `view` modes hold tool views. */
export type ModeKind = 'editor' | 'view' | 'sliding' | 'floating';

export interface SplitNode {
  readonly kind: 'split';
  readonly id: string;
  readonly orientation: Orientation;
  readonly children: readonly LayoutNode[];
  /** One per child, summing to 1. */
  readonly weights: readonly number[];
}

export interface ModeNode {
  readonly kind: 'mode';
  /** The mode id. */
  readonly id: string;
}

export type LayoutNode = SplitNode | ModeNode;

/** Position and size of a floating window, in pixels relative to the docking area. */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ModeState {
  readonly id: string;
  readonly kind: ModeKind;
  /** View instance ids, in tab order. */
  readonly views: readonly string[];
  readonly selected: string | null;
  /** Defined by a module (kept when empty), as opposed to created by splitting or floating. */
  readonly permanent: boolean;
  /** For sliding modes. */
  readonly side?: DockEdge;
  /** For floating modes. */
  readonly bounds?: Bounds;
}

/** An open view instance. */
export interface OpenView {
  /** The registered view (`Windows/Views/<viewId>`). */
  readonly viewId: string;
  /** Distinguishes instances of a non-singleton view, e.g. a document id. */
  readonly key: string | null;
  /** The view's serialised state, from `serializeState()`. */
  readonly state?: unknown;
  /** For minimised and floating views: the mode to dock back into. */
  readonly restoreTo?: string;
  /** Set when a window group opened the view; closing the group closes it. */
  readonly openedByGroup?: string;
  /**
   * What the view showed in its tab when the layout was saved, where that differs from its
   * definition. A restored view shows it until its component is created and sets its own.
   */
  readonly presentation?: ViewPresentation;
}

/** A view's tab title, tooltip and icon, as kept with the layout. */
export interface ViewPresentation {
  readonly displayName?: string;
  readonly tooltip?: string;
  readonly icon?: string | null;
}

/** A mode defined in the `Windows/Modes` folder. */
export interface ModeDefinition {
  readonly id: string;
  readonly kind: 'editor' | 'view';
  readonly area: ModeArea;
  /** Share of the area it gets in the default layout. */
  readonly weight?: number;
}

export interface WindowLayout {
  readonly version: 1;
  readonly root: LayoutNode;
  readonly modes: Readonly<Record<string, ModeState>>;
  /** Open view instances by instance id. */
  readonly views: Readonly<Record<string, OpenView>>;
  /** The maximised mode, if any. */
  readonly maximized: string | null;
  /** The active view instance. */
  readonly active: string | null;
  /** Last state of closed views with `persistence: 'always'`, by instance id. */
  readonly closedStates: Readonly<Record<string, unknown>>;
  /** View ids the layout has seen, so `openAtStartup` applies only once. */
  readonly known: readonly string[];
  /** Counter for generated mode and split ids. */
  readonly nextId: number;
}

/** The four sliding sides, as mode ids. */
export const SLIDING_MODES: Readonly<Record<DockEdge, string>> = {
  left: 'slide-left',
  right: 'slide-right',
  bottom: 'slide-bottom',
  top: 'slide-top',
};

const MIN_WEIGHT = 0.05;

/** The id of the root split. Generated split ids start with `split-`, so they never collide with mode ids. */
export const ROOT_ID = 'split-root';

// ---------------------------------------------------------------------------------------------
// Creating layouts

/**
 * The default layout for a set of mode definitions: left modes stacked in a left column, right
 * modes in a right column, and the middle column holding top modes, the center (editor) modes
 * side by side, and bottom modes.
 */
export function createLayout(definitions: readonly ModeDefinition[]): WindowLayout {
  const empty: WindowLayout = {
    version: 1,
    root: { kind: 'split', id: ROOT_ID, orientation: 'horizontal', children: [], weights: [] },
    modes: {},
    views: {},
    maximized: null,
    active: null,
    closedStates: {},
    known: [],
    nextId: 1,
  };
  const byArea = (area: ModeArea) => definitions.filter((d) => d.area === area);
  const stack = (
    id: string,
    orientation: Orientation,
    defs: readonly ModeDefinition[],
  ): LayoutNode | null => {
    if (defs.length === 0) return null;
    if (defs.length === 1) return modeNode(defs[0]?.id ?? '');
    return split(
      id,
      orientation,
      defs.map((d) => modeNode(d.id)),
      defs.map((d) => d.weight ?? 1),
    );
  };

  const center = stack('split-center', 'horizontal', byArea('center'));
  const top = byArea('top');
  const bottom = byArea('bottom');
  const middleChildren: LayoutNode[] = [];
  const middleWeights: number[] = [];
  for (const d of top) {
    middleChildren.push(modeNode(d.id));
    middleWeights.push(d.weight ?? 0.25);
  }
  if (center) {
    middleChildren.push(center);
    middleWeights.push(1 - [...top, ...bottom].reduce((sum, d) => sum + (d.weight ?? 0.25), 0));
  }
  for (const d of bottom) {
    middleChildren.push(modeNode(d.id));
    middleWeights.push(d.weight ?? 0.25);
  }
  const middle =
    middleChildren.length === 1
      ? middleChildren[0]
      : middleChildren.length
        ? split('split-middle', 'vertical', middleChildren, middleWeights)
        : null;

  const left = stack('split-left', 'vertical', byArea('left'));
  const right = stack('split-right', 'vertical', byArea('right'));
  const columns: [LayoutNode, number][] = [];
  if (left) columns.push([left, 0.2]);
  if (middle) columns.push([middle, 0.6]);
  if (right) columns.push([right, 0.2]);

  const modes: Record<string, ModeState> = {};
  for (const d of definitions)
    modes[d.id] = { id: d.id, kind: d.kind, views: [], selected: null, permanent: true };
  for (const [side, id] of Object.entries(SLIDING_MODES)) {
    modes[id] = {
      id,
      kind: 'sliding',
      views: [],
      selected: null,
      permanent: true,
      side: side as DockEdge,
    };
  }
  return {
    ...empty,
    root: split(
      ROOT_ID,
      'horizontal',
      columns.map(([n]) => n),
      columns.map(([, w]) => w),
    ),
    modes,
  };
}

/**
 * Adds defined modes the layout does not have yet (e.g. from a module enabled later), placing each
 * at its area's edge of the whole docking area. Existing modes are marked permanent.
 */
export function ensureModes(
  layout: WindowLayout,
  definitions: readonly ModeDefinition[],
): WindowLayout {
  let next = layout;
  for (const d of definitions) {
    const existing = next.modes[d.id];
    if (existing) {
      if (!existing.permanent) next = withMode(next, { ...existing, permanent: true });
      continue;
    }
    next = withMode(next, { id: d.id, kind: d.kind, views: [], selected: null, permanent: true });
    const node = modeNode(d.id);
    const id = `split-${String(next.nextId)}`;
    next = { ...next, nextId: next.nextId + 1 };
    const weight = d.weight ?? (d.area === 'center' ? 0.5 : 0.2);
    switch (d.area) {
      case 'left':
        next = { ...next, root: split(id, 'horizontal', [node, next.root], [weight, 1 - weight]) };
        break;
      case 'right':
        next = { ...next, root: split(id, 'horizontal', [next.root, node], [1 - weight, weight]) };
        break;
      case 'top':
        next = { ...next, root: split(id, 'vertical', [node, next.root], [weight, 1 - weight]) };
        break;
      case 'bottom':
        next = { ...next, root: split(id, 'vertical', [next.root, node], [1 - weight, weight]) };
        break;
      case 'center': {
        const editor = Object.values(next.modes).find(
          (m) => m.kind === 'editor' && m.id !== d.id && inTree(next.root, m.id),
        );
        next = editor
          ? {
              ...next,
              root: replaceNode(
                next.root,
                editor.id,
                split(id, 'horizontal', [modeNode(editor.id), node], [0.5, 0.5]),
              ),
            }
          : { ...next, root: split(id, 'horizontal', [next.root, node], [0.5, 0.5]) };
        break;
      }
    }
  }
  for (const [side, id] of Object.entries(SLIDING_MODES)) {
    if (!next.modes[id])
      next = withMode(next, {
        id,
        kind: 'sliding',
        views: [],
        selected: null,
        permanent: true,
        side: side as DockEdge,
      });
  }
  return next;
}

// ---------------------------------------------------------------------------------------------
// Views

/**
 * Opens a view instance in `modeId` (or the best existing mode of the same kind) at `index`
 * (default: the end), and selects it. An instance that is already open is moved instead.
 */
export function addView(
  layout: WindowLayout,
  instanceId: string,
  view: OpenView,
  modeId: string,
  index?: number,
): WindowLayout {
  if (layout.views[instanceId]) return moveView(layout, instanceId, modeId, index);
  const target = resolveMode(layout, modeId);
  const known = layout.known.includes(view.viewId) ? layout.known : [...layout.known, view.viewId];
  const next = {
    ...layout,
    views: { ...layout.views, [instanceId]: view },
    known,
    closedStates: omit(layout.closedStates, instanceId),
  };
  return insertIntoMode(next, instanceId, target, index);
}

/** Closes a view instance. Empty generated modes disappear. */
export function removeView(
  layout: WindowLayout,
  instanceId: string,
  closedState?: unknown,
): WindowLayout {
  if (!layout.views[instanceId]) return layout;
  const next: WindowLayout = {
    ...takeFromMode(layout, instanceId),
    views: omit(layout.views, instanceId),
    active: layout.active === instanceId ? null : layout.active,
    closedStates:
      closedState === undefined
        ? layout.closedStates
        : { ...layout.closedStates, [instanceId]: closedState },
  };
  return cleanup(next);
}

/**
 * Moves a view instance to `modeId` so that it ends up at `index` (default: the end), selecting
 * it. Within one mode this reorders, like dragging a tab.
 */
export function moveView(
  layout: WindowLayout,
  instanceId: string,
  modeId: string,
  index?: number,
): WindowLayout {
  const view = layout.views[instanceId];
  if (!view) return layout;
  const target = resolveMode(layout, modeId);
  const docked: OpenView = omit(view, 'restoreTo');
  const keepsRestore =
    layout.modes[target]?.kind === 'sliding' || layout.modes[target]?.kind === 'floating';
  const next: WindowLayout = {
    ...takeFromMode(layout, instanceId),
    views: { ...layout.views, [instanceId]: keepsRestore ? view : docked },
  };
  return cleanup(insertIntoMode(next, instanceId, target, index));
}

/**
 * Moves a view instance next to `targetModeId`, splitting that mode on `edge`: the view gets a new
 * mode of the target's kind, beside the target.
 */
export function splitWithView(
  layout: WindowLayout,
  instanceId: string,
  targetModeId: string,
  edge: DockEdge,
): WindowLayout {
  const target = layout.modes[targetModeId];
  if (!layout.views[instanceId] || !target || !inTree(layout.root, targetModeId)) return layout;
  const modeId = `mode-${String(layout.nextId)}`;
  const splitId = `split-${String(layout.nextId)}`;
  let next: WindowLayout = withMode(
    { ...layout, nextId: layout.nextId + 1 },
    {
      id: modeId,
      kind: target.kind === 'editor' ? 'editor' : 'view',
      views: [],
      selected: null,
      permanent: false,
    },
  );
  next = { ...next, root: insertBeside(next.root, targetModeId, modeNode(modeId), edge, splitId) };
  return moveView(next, instanceId, modeId);
}

/** Selects a view instance in its mode. */
export function selectView(layout: WindowLayout, instanceId: string): WindowLayout {
  const modeId = modeOf(layout, instanceId);
  const mode = modeId ? layout.modes[modeId] : undefined;
  if (!mode || mode.selected === instanceId) return layout;
  return withMode(layout, { ...mode, selected: instanceId });
}

/** Sets the active view instance (and selects it). `null` clears it. */
export function setActive(layout: WindowLayout, instanceId: string | null): WindowLayout {
  if (instanceId === null) return layout.active === null ? layout : { ...layout, active: null };
  if (!layout.views[instanceId]) return layout;
  const selected = selectView(layout, instanceId);
  return selected.active === instanceId ? selected : { ...selected, active: instanceId };
}

/** Updates the stored state of a view instance. */
export function setViewState(
  layout: WindowLayout,
  instanceId: string,
  state: unknown,
): WindowLayout {
  const view = layout.views[instanceId];
  if (!view) return layout;
  return { ...layout, views: { ...layout.views, [instanceId]: { ...view, state } } };
}

/** Sets or (with `undefined`) clears what a view instance's tab showed. */
export function setViewPresentation(
  layout: WindowLayout,
  instanceId: string,
  presentation: ViewPresentation | undefined,
): WindowLayout {
  const view = layout.views[instanceId];
  if (!view) return layout;
  const next = presentation ? { ...view, presentation } : omit(view, 'presentation');
  return { ...layout, views: { ...layout.views, [instanceId]: next } };
}

/** Minimises a view instance to the sliding side nearest its mode. Editor views cannot be minimised. */
export function minimizeView(layout: WindowLayout, instanceId: string): WindowLayout {
  const modeId = modeOf(layout, instanceId);
  const mode = modeId ? layout.modes[modeId] : undefined;
  if (!modeId || !mode || mode.kind === 'editor' || mode.kind === 'sliding') return layout;
  const side = mode.kind === 'floating' ? 'right' : sideOf(layout, modeId);
  const restoreTo = layout.views[instanceId]?.restoreTo ?? modeId;
  const moved = moveView(layout, instanceId, SLIDING_MODES[side]);
  return withRestore(moved, instanceId, restoreTo);
}

/** Floats a view instance in a new floating window. */
export function floatView(layout: WindowLayout, instanceId: string, bounds: Bounds): WindowLayout {
  const modeId = modeOf(layout, instanceId);
  if (!modeId) return layout;
  const restoreTo = layout.views[instanceId]?.restoreTo ?? modeId;
  const floatId = `float-${String(layout.nextId)}`;
  const next = withMode(
    { ...layout, nextId: layout.nextId + 1 },
    { id: floatId, kind: 'floating', views: [], selected: null, permanent: false, bounds },
  );
  return withRestore(moveView(next, instanceId, floatId), instanceId, restoreTo);
}

/** Docks a minimised or floating view instance back into the mode it came from. */
export function dockView(layout: WindowLayout, instanceId: string): WindowLayout {
  const view = layout.views[instanceId];
  if (!view) return layout;
  const modeId = modeOf(layout, instanceId);
  const kind = modeId ? layout.modes[modeId]?.kind : undefined;
  if (kind !== 'sliding' && kind !== 'floating') return layout;
  return moveView(layout, instanceId, view.restoreTo ?? fallbackMode(layout, 'view'));
}

// ---------------------------------------------------------------------------------------------
// Modes and splits

/** Maximises a mode (it fills the docking area), or restores the layout with `null`. */
export function setMaximized(layout: WindowLayout, modeId: string | null): WindowLayout {
  if (modeId !== null && !inTree(layout.root, modeId)) return layout;
  return layout.maximized === modeId ? layout : { ...layout, maximized: modeId };
}

/** Sets the weights of a split's children, keeping each above a minimum and summing to 1. */
export function setWeights(
  layout: WindowLayout,
  splitId: string,
  weights: readonly number[],
): WindowLayout {
  return {
    ...layout,
    root: mapSplit(layout.root, splitId, (s) =>
      weights.length === s.children.length ? { ...s, weights: normalize(weights) } : s,
    ),
  };
}

/**
 * Resizes the visible children of a split, as a splitter does: `childIds` are the visible
 * children's node ids and `weights` their new shares among themselves. Hidden children keep
 * their weight, and the visible ones keep their combined share.
 */
export function setVisibleWeights(
  layout: WindowLayout,
  splitId: string,
  childIds: readonly string[],
  weights: readonly number[],
): WindowLayout {
  return {
    ...layout,
    root: mapSplit(layout.root, splitId, (s) => {
      const indices = childIds.map((id) => s.children.findIndex((c) => c.id === id));
      if (indices.some((i) => i === -1) || indices.length !== weights.length) return s;
      const share = indices.reduce((sum, i) => sum + (s.weights[i] ?? 0), 0);
      const given = normalize(weights);
      const next = [...s.weights];
      indices.forEach((childIndex, k) => (next[childIndex] = (given[k] ?? 0) * share));
      return { ...s, weights: normalize(next) };
    }),
  };
}

/** Moves a floating window. */
export function setBounds(layout: WindowLayout, modeId: string, bounds: Bounds): WindowLayout {
  const mode = layout.modes[modeId];
  return mode?.kind === 'floating' ? withMode(layout, { ...mode, bounds }) : layout;
}

// ---------------------------------------------------------------------------------------------
// Queries

/** The mode holding a view instance. */
export function modeOf(layout: WindowLayout, instanceId: string): string | null {
  return Object.values(layout.modes).find((m) => m.views.includes(instanceId))?.id ?? null;
}

/** Whether a node with `id` is in the tree. */
export function inTree(node: LayoutNode, id: string): boolean {
  return node.id === id || (node.kind === 'split' && node.children.some((c) => inTree(c, id)));
}

/** The first permanent mode of a kind in the tree, used when a requested mode does not exist. */
export function fallbackMode(layout: WindowLayout, kind: 'editor' | 'view'): string {
  const inLayout = Object.values(layout.modes).filter((m) => inTree(layout.root, m.id));
  return (
    inLayout.find((m) => m.kind === kind && m.permanent)?.id ??
    inLayout.find((m) => m.kind === 'editor')?.id ??
    inLayout[0]?.id ??
    SLIDING_MODES.right
  );
}

/** A mode's rectangle in the docking area, in fractions of its width and height. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The regions of every mode in the (visible) tree. */
export function regions(
  node: LayoutNode,
  area: Region = { x: 0, y: 0, width: 1, height: 1 },
): Map<string, Region> {
  const result = new Map<string, Region>();
  if (node.kind === 'mode') {
    result.set(node.id, area);
    return result;
  }
  let offset = 0;
  node.children.forEach((child, i) => {
    const weight = node.weights[i] ?? 0;
    const childArea =
      node.orientation === 'horizontal'
        ? {
            x: area.x + offset * area.width,
            y: area.y,
            width: weight * area.width,
            height: area.height,
          }
        : {
            x: area.x,
            y: area.y + offset * area.height,
            width: area.width,
            height: weight * area.height,
          };
    offset += weight;
    for (const [id, region] of regions(child, childArea)) result.set(id, region);
  });
  return result;
}

/** The docking-area edge nearest a mode: where its views slide when minimised. */
export function sideOf(layout: WindowLayout, modeId: string): DockEdge {
  const region =
    regions(visibleTree(layout) ?? layout.root).get(modeId) ?? regions(layout.root).get(modeId);
  if (!region) return 'left';
  // Compare the mode's center with the docking area's: a full-width bottom panel touches the left
  // and right edges too, but it is clearly at the bottom.
  const dx = region.x + region.width / 2 - 0.5;
  const dy = region.y + region.height / 2 - 0.5;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy > 0 ? 'bottom' : 'top';
}

/**
 * The tree as shown: modes without views are hidden (except editor modes, which show an empty
 * document area), splits without visible children disappear, and weights are renormalised.
 * Splits keep their ids (even with one visible child), so splitters can resize the real tree.
 * `null` if nothing is visible.
 */
export function visibleTree(layout: WindowLayout): LayoutNode | null {
  const visit = (node: LayoutNode): LayoutNode | null => {
    if (node.kind === 'mode') {
      const mode = layout.modes[node.id];
      return mode && (mode.views.length > 0 || mode.kind === 'editor') ? node : null;
    }
    const kept: [LayoutNode, number][] = [];
    node.children.forEach((child, i) => {
      const visible = visit(child);
      if (visible) kept.push([visible, node.weights[i] ?? 0]);
    });
    if (kept.length === 0) return null;
    return { ...node, children: kept.map(([c]) => c), weights: normalize(kept.map(([, w]) => w)) };
  };
  return visit(layout.root);
}

// ---------------------------------------------------------------------------------------------
// Persistence

/**
 * Checks persisted data and returns it as a layout, or `null` if it is not a usable layout. Views
 * listed in modes but missing from `views` (or the other way round) are dropped.
 */
export function parseLayout(data: unknown): WindowLayout | null {
  if (typeof data !== 'object' || data === null) return null;
  const l = data as Partial<WindowLayout>;
  if (
    l.version !== 1 ||
    !isNode(l.root) ||
    typeof l.modes !== 'object' ||
    typeof l.views !== 'object'
  )
    return null;
  const views = l.views as Record<string, OpenView>;
  const modes: Record<string, ModeState> = {};
  for (const [id, mode] of Object.entries(l.modes as Record<string, ModeState>)) {
    if (!Array.isArray(mode.views)) return null;
    const kept = (mode.views as unknown[]).filter(
      (v): v is string => typeof v === 'string' && v in views,
    );
    modes[id] = {
      ...mode,
      id,
      views: kept,
      selected: mode.selected && kept.includes(mode.selected) ? mode.selected : (kept[0] ?? null),
    };
  }
  const placed = new Set(Object.values(modes).flatMap((m) => m.views));
  const keptViews = Object.fromEntries(
    Object.entries(views).filter(([id, v]) => placed.has(id) && typeof v.viewId === 'string'),
  );
  const active = typeof l.active === 'string' && l.active in keptViews ? l.active : null;
  return cleanup({
    version: 1,
    root: l.root,
    modes,
    views: keptViews,
    maximized: typeof l.maximized === 'string' ? l.maximized : null,
    active,
    closedStates: typeof l.closedStates === 'object' ? l.closedStates : {},
    known: Array.isArray(l.known) ? l.known.filter((k): k is string => typeof k === 'string') : [],
    nextId: typeof l.nextId === 'number' ? l.nextId : 1,
  });
}

function isNode(value: unknown): value is LayoutNode {
  if (typeof value !== 'object' || value === null) return false;
  const n = value as {
    kind?: unknown;
    id?: unknown;
    orientation?: unknown;
    children?: unknown;
    weights?: unknown;
  };
  if (n.kind === 'mode') return typeof n.id === 'string';
  return (
    n.kind === 'split' &&
    typeof n.id === 'string' &&
    (n.orientation === 'horizontal' || n.orientation === 'vertical') &&
    Array.isArray(n.children) &&
    Array.isArray(n.weights) &&
    n.children.length === n.weights.length &&
    n.children.every(isNode)
  );
}

// ---------------------------------------------------------------------------------------------
// Internals

function modeNode(id: string): ModeNode {
  return { kind: 'mode', id };
}

function split(
  id: string,
  orientation: Orientation,
  children: readonly LayoutNode[],
  weights: readonly number[],
): SplitNode {
  return { kind: 'split', id, orientation, children, weights: normalize(weights) };
}

function normalize(weights: readonly number[]): number[] {
  const clamped = weights.map((w) => (Number.isFinite(w) && w > MIN_WEIGHT ? w : MIN_WEIGHT));
  const sum = clamped.reduce((a, b) => a + b, 0);
  return clamped.map((w) => w / sum);
}

function withMode(layout: WindowLayout, mode: ModeState): WindowLayout {
  return { ...layout, modes: { ...layout.modes, [mode.id]: mode } };
}

function withRestore(layout: WindowLayout, instanceId: string, restoreTo: string): WindowLayout {
  const view = layout.views[instanceId];
  return view
    ? { ...layout, views: { ...layout.views, [instanceId]: { ...view, restoreTo } } }
    : layout;
}

/** The mode to put a view in: the requested one if it exists, otherwise a fallback. */
function resolveMode(layout: WindowLayout, modeId: string): string {
  const mode = layout.modes[modeId];
  if (mode && (mode.kind === 'sliding' || mode.kind === 'floating' || inTree(layout.root, modeId)))
    return modeId;
  return fallbackMode(layout, mode?.kind === 'editor' ? 'editor' : 'view');
}

function insertIntoMode(
  layout: WindowLayout,
  instanceId: string,
  modeId: string,
  index?: number,
): WindowLayout {
  const mode = layout.modes[modeId];
  if (!mode) return layout;
  const views = [...mode.views.filter((v) => v !== instanceId)];
  const at = index === undefined ? views.length : Math.max(0, Math.min(index, views.length));
  views.splice(at, 0, instanceId);
  return withMode(layout, { ...mode, views, selected: instanceId });
}

function takeFromMode(layout: WindowLayout, instanceId: string): WindowLayout {
  const modeId = modeOf(layout, instanceId);
  const mode = modeId ? layout.modes[modeId] : undefined;
  if (!mode) return layout;
  const index = mode.views.indexOf(instanceId);
  const views = mode.views.filter((v) => v !== instanceId);
  const selected =
    mode.selected === instanceId
      ? (views[Math.min(index, views.length - 1)] ?? null)
      : mode.selected;
  return withMode(layout, { ...mode, views, selected });
}

/** Drops empty generated modes, collapses splits with one child, and clears a stale maximise. */
function cleanup(layout: WindowLayout): WindowLayout {
  const modes = Object.fromEntries(
    Object.entries(layout.modes).filter(([, m]) => m.permanent || m.views.length > 0),
  );
  const prune = (node: LayoutNode): LayoutNode | null => {
    if (node.kind === 'mode') return node.id in modes ? node : null;
    const kept: [LayoutNode, number][] = [];
    node.children.forEach((child, i) => {
      const pruned = prune(child);
      if (pruned) kept.push([pruned, node.weights[i] ?? 0]);
    });
    if (kept.length === 0) return null;
    if (kept.length === 1 && node.id !== ROOT_ID) return kept[0]?.[0] ?? null;
    return { ...node, children: kept.map(([c]) => c), weights: normalize(kept.map(([, w]) => w)) };
  };
  const root = prune(layout.root) ?? {
    kind: 'split',
    id: ROOT_ID,
    orientation: 'horizontal',
    children: [],
    weights: [],
  };
  const maximized =
    layout.maximized &&
    inTree(root, layout.maximized) &&
    (modes[layout.maximized]?.views.length ?? 0) > 0
      ? layout.maximized
      : null;
  return { ...layout, modes, root, maximized };
}

/** Replaces the mode node `modeId` with `replacement`. */
function replaceNode(node: LayoutNode, modeId: string, replacement: LayoutNode): LayoutNode {
  if (node.kind === 'mode') return node.id === modeId ? replacement : node;
  return { ...node, children: node.children.map((c) => replaceNode(c, modeId, replacement)) };
}

/** A copy of `record` without `key`. */
function omit<T extends object, K extends keyof T & string>(record: T, key: K): Omit<T, K> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key)) as Omit<T, K>;
}

function mapSplit(node: LayoutNode, id: string, update: (s: SplitNode) => SplitNode): LayoutNode {
  if (node.kind === 'mode') return node;
  const updated = node.id === id ? update(node) : node;
  return { ...updated, children: updated.children.map((c) => mapSplit(c, id, update)) };
}

/** Puts `addition` next to the mode `targetId`, on `edge`. */
function insertBeside(
  root: LayoutNode,
  targetId: string,
  addition: LayoutNode,
  edge: DockEdge,
  splitId: string,
): LayoutNode {
  const orientation: Orientation = edge === 'left' || edge === 'right' ? 'horizontal' : 'vertical';
  const before = edge === 'left' || edge === 'top';
  const visit = (node: LayoutNode): LayoutNode => {
    if (node.kind === 'mode') {
      if (node.id !== targetId) return node;
      return split(splitId, orientation, before ? [addition, node] : [node, addition], [0.5, 0.5]);
    }
    const index = node.children.findIndex((c) => c.kind === 'mode' && c.id === targetId);
    if (index !== -1 && node.orientation === orientation) {
      const weight = node.weights[index] ?? 0;
      const children = [...node.children];
      const weights = [...node.weights];
      children.splice(before ? index : index + 1, 0, addition);
      weights.splice(index, 1, weight / 2);
      weights.splice(before ? index : index + 1, 0, weight / 2);
      return { ...node, children, weights: normalize(weights) };
    }
    return { ...node, children: node.children.map(visit) };
  };
  return visit(root);
}
