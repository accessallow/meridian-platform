import {
  addView,
  createLayout,
  dockView,
  ensureModes,
  fallbackMode,
  floatView,
  inTree,
  LayoutNode,
  minimizeView,
  ModeDefinition,
  modeOf,
  moveView,
  parseLayout,
  regions,
  removeView,
  ROOT_ID,
  selectView,
  setActive,
  setBounds,
  setMaximized,
  setViewState,
  setVisibleWeights,
  setWeights,
  sideOf,
  SLIDING_MODES,
  splitWithView,
  visibleTree,
  WindowLayout,
} from './layout';

const STANDARD: ModeDefinition[] = [
  { id: 'editor', kind: 'editor', area: 'center' },
  { id: 'explorer', kind: 'view', area: 'left' },
  { id: 'navigator', kind: 'view', area: 'left' },
  { id: 'properties', kind: 'view', area: 'right' },
  { id: 'output', kind: 'view', area: 'bottom' },
];

const view = (viewId: string, key: string | null = null) => ({ viewId, key });

/** A compact picture of a tree: `h(explorer|v(editor|output))`. */
function shape(node: LayoutNode | null): string {
  if (!node) return '∅';
  if (node.kind === 'mode') return node.id;
  return `${node.orientation === 'horizontal' ? 'h' : 'v'}(${node.children.map(shape).join('|')})`;
}

function standard(): WindowLayout {
  return createLayout(STANDARD);
}

function withViews(...placements: [string, string][]): WindowLayout {
  return placements.reduce((l, [id, mode]) => addView(l, id, view(id), mode), standard());
}

describe('createLayout', () => {
  it('arranges modes by area: left column, middle column (editor over bottom), right column', () => {
    const layout = standard();
    expect(shape(layout.root)).toBe('h(v(explorer|navigator)|v(editor|output)|properties)');
    expect(layout.root.id).toBe(ROOT_ID);
    expect(Object.keys(layout.modes).sort()).toEqual(
      [
        'editor',
        'explorer',
        'navigator',
        'output',
        'properties',
        ...Object.values(SLIDING_MODES),
      ].sort(),
    );
    expect(layout.modes['explorer']).toEqual({
      id: 'explorer',
      kind: 'view',
      views: [],
      selected: null,
      permanent: true,
    });
    expect(layout.modes['slide-left']?.side).toBe('left');
  });

  it('weights columns and areas, and puts several center modes side by side and top modes above', () => {
    const layout = createLayout([
      { id: 'a', kind: 'editor', area: 'center' },
      { id: 'b', kind: 'editor', area: 'center' },
      { id: 'banner', kind: 'view', area: 'top', weight: 0.1 },
      { id: 'out', kind: 'view', area: 'bottom', weight: 0.3 },
    ]);
    expect(shape(layout.root)).toBe('h(v(banner|h(a|b)|out))');
    const middle = layout.root.kind === 'split' ? layout.root.children[0] : null;
    expect(middle?.kind === 'split' && middle.weights.map((w) => Number(w.toFixed(2)))).toEqual([
      0.1, 0.6, 0.3,
    ]);
    const columns = standard().root;
    expect(columns.kind === 'split' && columns.weights.map((w) => Number(w.toFixed(2)))).toEqual([
      0.2, 0.6, 0.2,
    ]);
  });

  it('handles an empty definition list', () => {
    expect(shape(createLayout([]).root)).toBe('h()');
  });
});

describe('ensureModes', () => {
  it('adds new modes at their area edge, and center modes beside the editor', () => {
    let layout = standard();
    layout = ensureModes(layout, [
      ...STANDARD,
      { id: 'palette', kind: 'view', area: 'right' },
      { id: 'tools', kind: 'view', area: 'left' },
      { id: 'banner', kind: 'view', area: 'top' },
      { id: 'console', kind: 'view', area: 'bottom' },
      { id: 'preview', kind: 'editor', area: 'center' },
    ]);
    expect(shape(layout.root)).toBe(
      'v(v(banner|h(tools|h(h(v(explorer|navigator)|v(h(editor|preview)|output)|properties)|palette)))|console)',
    );
    expect(layout.modes['preview']?.kind).toBe('editor');
  });

  it('marks existing modes permanent and restores missing sliding modes', () => {
    let layout = splitWithView(withViews(['a', 'editor']), 'a', 'editor', 'right');
    const generated = modeOf(layout, 'a') ?? '';
    layout = {
      ...layout,
      modes: Object.fromEntries(Object.entries(layout.modes).filter(([id]) => id !== 'slide-top')),
    };
    layout = ensureModes(layout, [{ id: generated, kind: 'editor', area: 'center' }]);
    expect(layout.modes[generated]?.permanent).toBe(true);
    expect(layout.modes['slide-top']?.side).toBe('top');
  });

  it('puts a center mode at the edge when there is no editor in the tree', () => {
    const layout = ensureModes(createLayout([{ id: 'a', kind: 'view', area: 'left' }]), [
      { id: 'docs', kind: 'editor', area: 'center' },
    ]);
    expect(shape(layout.root)).toBe('h(h(a)|docs)');
  });
});

describe('views', () => {
  it('adds views at the end or an index, selects them and remembers their view id', () => {
    let layout = withViews(['a', 'explorer'], ['b', 'explorer']);
    layout = addView(layout, 'c', view('c'), 'explorer', 0);
    expect(layout.modes['explorer']?.views).toEqual(['c', 'a', 'b']);
    expect(layout.modes['explorer']?.selected).toBe('c');
    expect(layout.known).toEqual(['a', 'b', 'c']);
    expect(modeOf(layout, 'b')).toBe('explorer');
    expect(modeOf(layout, 'zz')).toBeNull();
  });

  it('falls back to a mode of the right kind when the requested mode is unknown', () => {
    const layout = withViews(['doc', 'nowhere']);
    expect(modeOf(layout, 'doc')).toBe('explorer');
    expect(fallbackMode(layout, 'editor')).toBe('editor');
  });

  it('moves an open view instead of adding it twice, and restores its closed state', () => {
    let layout = withViews(['a', 'explorer']);
    layout = removeView(layout, 'a', { scroll: 5 });
    expect(layout.closedStates).toEqual({ a: { scroll: 5 } });
    layout = addView(layout, 'a', view('a'), 'output');
    layout = addView(layout, 'a', view('a'), 'properties');
    expect(modeOf(layout, 'a')).toBe('properties');
    expect(layout.closedStates).toEqual({});
  });

  it('selects the neighbour when the selected view closes, and clears the active view', () => {
    let layout = withViews(['a', 'explorer'], ['b', 'explorer'], ['c', 'explorer']);
    layout = setActive(selectView(layout, 'b'), 'b');
    layout = removeView(layout, 'b');
    expect(layout.modes['explorer']?.selected).toBe('c');
    expect(layout.active).toBeNull();
    layout = removeView(layout, 'c');
    expect(layout.modes['explorer']?.selected).toBe('a');
    expect(removeView(layout, 'missing')).toBe(layout);
  });

  it('reorders within a mode: the index is the final position', () => {
    let layout = withViews(['a', 'output'], ['b', 'output'], ['c', 'output']);
    layout = moveView(layout, 'a', 'output', 2);
    expect(layout.modes['output']?.views).toEqual(['b', 'c', 'a']);
    layout = moveView(layout, 'a', 'output', 1);
    expect(layout.modes['output']?.views).toEqual(['b', 'a', 'c']);
    layout = moveView(layout, 'c', 'output', 0);
    expect(layout.modes['output']?.views).toEqual(['c', 'b', 'a']);
    expect(moveView(layout, 'ghost', 'output')).toBe(layout);
  });

  it('moves between modes, and drops a generated mode that becomes empty', () => {
    let layout = withViews(['a', 'editor'], ['b', 'editor']);
    layout = splitWithView(layout, 'b', 'editor', 'right');
    const generated = modeOf(layout, 'b') ?? '';
    expect(generated).toMatch(/^mode-/);
    layout = moveView(layout, 'b', 'editor', 0);
    expect(layout.modes[generated]).toBeUndefined();
    expect(inTree(layout.root, generated)).toBe(false);
    expect(layout.modes['editor']?.views).toEqual(['b', 'a']);
  });

  it('keeps a permanent mode that becomes empty', () => {
    const layout = removeView(withViews(['a', 'explorer']), 'a');
    expect(layout.modes['explorer']?.views).toEqual([]);
    expect(inTree(layout.root, 'explorer')).toBe(true);
  });

  it('stores view state and selection, ignoring unknown views', () => {
    let layout = withViews(['a', 'explorer'], ['b', 'explorer']);
    layout = setViewState(layout, 'a', { expanded: ['x'] });
    expect(layout.views['a']?.state).toEqual({ expanded: ['x'] });
    expect(setViewState(layout, 'nope', 1)).toBe(layout);
    expect(selectView(layout, 'b')).toBe(layout);
    expect(selectView(layout, 'nope')).toBe(layout);
    expect(setActive(layout, 'nope')).toBe(layout);
    expect(setActive(setActive(layout, 'a'), null).active).toBeNull();
    expect(setActive(layout, null)).toBe(layout);
  });
});

describe('splitting', () => {
  it('splits a mode on each edge, inside or around its parent split', () => {
    const base = withViews(
      ['doc', 'editor'],
      ['x', 'editor'],
      ['y', 'editor'],
      ['z', 'editor'],
      ['w', 'editor'],
    );
    let layout = splitWithView(base, 'x', 'editor', 'right');
    expect(shape(layout.root)).toBe(
      'h(v(explorer|navigator)|v(h(editor|mode-1)|output)|properties)',
    );
    layout = splitWithView(layout, 'y', 'editor', 'top');
    expect(shape(layout.root)).toBe(
      'h(v(explorer|navigator)|v(h(v(mode-2|editor)|mode-1)|output)|properties)',
    );
    layout = splitWithView(layout, 'z', 'mode-1', 'bottom');
    layout = splitWithView(layout, 'w', 'explorer', 'left');
    expect(modeOf(layout, 'w')).toBe('mode-4');
    const explorerColumn = layout.root.kind === 'split' ? layout.root.children[0] : null;
    expect(shape(explorerColumn ?? null)).toBe('v(h(mode-4|explorer)|navigator)');
    expect(layout.modes['mode-1']?.kind).toBe('editor');
    expect(layout.modes['mode-4']?.kind).toBe('view');
  });

  it('inserts beside a sibling of the same orientation, halving its weight', () => {
    let layout = withViews(['a', 'explorer'], ['b', 'explorer']);
    layout = splitWithView(layout, 'b', 'explorer', 'bottom');
    const column = layout.root.kind === 'split' ? layout.root.children[0] : null;
    expect(shape(column ?? null)).toBe('v(explorer|mode-1|navigator)');
    expect(column?.kind === 'split' && column.weights.map((w) => Number(w.toFixed(2)))).toEqual([
      0.25, 0.25, 0.5,
    ]);
  });

  it('ignores unknown views and targets outside the tree', () => {
    const layout = withViews(['a', 'explorer']);
    expect(splitWithView(layout, 'ghost', 'explorer', 'left')).toBe(layout);
    expect(splitWithView(layout, 'a', 'slide-left', 'left')).toBe(layout);
    expect(splitWithView(layout, 'a', 'nope', 'left')).toBe(layout);
  });
});

describe('minimising, floating and docking', () => {
  it('minimises to the nearest side and docks back', () => {
    let layout = withViews(
      ['tree', 'explorer'],
      ['props', 'properties'],
      ['log', 'output'],
      ['doc', 'editor'],
    );
    layout = minimizeView(layout, 'tree');
    layout = minimizeView(layout, 'props');
    layout = minimizeView(layout, 'log');
    expect([modeOf(layout, 'tree'), modeOf(layout, 'props'), modeOf(layout, 'log')]).toEqual([
      'slide-left',
      'slide-right',
      'slide-bottom',
    ]);
    expect(layout.views['tree']?.restoreTo).toBe('explorer');
    expect(minimizeView(layout, 'doc')).toBe(layout);
    expect(minimizeView(layout, 'tree')).toBe(layout);

    layout = dockView(layout, 'tree');
    expect(modeOf(layout, 'tree')).toBe('explorer');
    expect(layout.views['tree']?.restoreTo).toBeUndefined();
    expect(dockView(layout, 'tree')).toBe(layout);
    expect(dockView(layout, 'ghost')).toBe(layout);
    expect(minimizeView(layout, 'ghost')).toBe(layout);
  });

  it('floats views in their own window, moves the window, and docks back', () => {
    let layout = withViews(['log', 'output']);
    layout = floatView(layout, 'log', { x: 10, y: 20, width: 300, height: 200 });
    const floating = modeOf(layout, 'log') ?? '';
    expect(layout.modes[floating]).toMatchObject({
      kind: 'floating',
      bounds: { x: 10, y: 20, width: 300, height: 200 },
    });
    expect(inTree(layout.root, floating)).toBe(false);

    layout = setBounds(layout, floating, { x: 50, y: 60, width: 300, height: 200 });
    expect(layout.modes[floating]?.bounds?.x).toBe(50);
    expect(setBounds(layout, 'output', { x: 0, y: 0, width: 1, height: 1 })).toBe(layout);

    const minimized = minimizeView(layout, 'log');
    expect(modeOf(minimized, 'log')).toBe('slide-right');
    expect(minimized.views['log']?.restoreTo).toBe('output');
    expect(minimized.modes[floating]).toBeUndefined();

    layout = dockView(layout, 'log');
    expect(modeOf(layout, 'log')).toBe('output');
    expect(layout.modes[floating]).toBeUndefined();
    expect(floatView(layout, 'ghost', { x: 0, y: 0, width: 1, height: 1 })).toBe(layout);
  });

  it('docks to a fallback mode when the original mode is gone', () => {
    let layout = withViews(['doc', 'editor'], ['b', 'editor']);
    layout = splitWithView(layout, 'b', 'editor', 'right');
    layout = {
      ...layout,
      modes: { ...layout.modes, 'mode-1': { ...(layout.modes['mode-1'] ?? fail()), kind: 'view' } },
    };
    layout = minimizeView(layout, 'b');
    expect(layout.modes['mode-1']).toBeUndefined();
    layout = dockView(layout, 'b');
    expect(modeOf(layout, 'b')).toBe('explorer');
  });
});

describe('maximising and weights', () => {
  it('maximises a mode in the tree and clears when the mode empties', () => {
    let layout = withViews(['a', 'output']);
    layout = setMaximized(layout, 'output');
    expect(layout.maximized).toBe('output');
    expect(setMaximized(layout, 'output')).toBe(layout);
    expect(setMaximized(layout, 'slide-left')).toBe(layout);
    expect(removeView(layout, 'a').maximized).toBeNull();
    expect(setMaximized(layout, null).maximized).toBeNull();
  });

  it('normalises weights and enforces a minimum', () => {
    const layout = setWeights(standard(), ROOT_ID, [0, 3, 1]);
    const weights = layout.root.kind === 'split' ? layout.root.weights : [];
    expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(weights[0]).toBeGreaterThan(0);
    expect(weights[1]).toBeCloseTo(3 / 4.05);
    expect(setWeights(standard(), ROOT_ID, [1])).toEqual(standard());
  });
});

describe('setVisibleWeights', () => {
  it('resizes visible children within their share, leaving hidden children alone', () => {
    // Root: explorer column 0.2, middle 0.6, properties 0.2; properties is hidden.
    const layout = setVisibleWeights(
      withViews(['t', 'explorer']),
      ROOT_ID,
      ['split-left', 'split-middle'],
      [0.5, 0.5],
    );
    const weights =
      layout.root.kind === 'split' ? layout.root.weights.map((w) => Number(w.toFixed(2))) : [];
    expect(weights).toEqual([0.4, 0.4, 0.2]);
  });

  it('ignores unknown children or mismatched weights', () => {
    const layout = standard();
    expect(setVisibleWeights(layout, ROOT_ID, ['nope'], [1])).toEqual(layout);
    expect(setVisibleWeights(layout, ROOT_ID, ['split-left'], [0.5, 0.5])).toEqual(layout);
  });
});

describe('visibleTree and regions', () => {
  it('hides empty view modes but always shows the editor area', () => {
    expect(shape(visibleTree(standard()))).toBe('h(v(editor))');
    const layout = withViews(['tree', 'explorer'], ['log', 'output']);
    expect(shape(visibleTree(layout))).toBe('h(v(explorer)|v(editor|output))');
    const tree = visibleTree(layout);
    expect(tree?.kind === 'split' && tree.weights.map((w) => Number(w.toFixed(2)))).toEqual([
      0.25, 0.75,
    ]);
    expect(visibleTree(createLayout([{ id: 'a', kind: 'view', area: 'left' }]))).toBeNull();
  });

  it('computes mode regions and the nearest side', () => {
    const layout = withViews(['tree', 'explorer'], ['log', 'output'], ['props', 'properties']);
    const all = regions(layout.root);
    expect(all.get('explorer')).toEqual({ x: 0, y: 0, width: 0.2, height: 0.5 });
    expect(sideOf(layout, 'explorer')).toBe('left');
    expect(sideOf(layout, 'properties')).toBe('right');
    expect(sideOf(layout, 'output')).toBe('bottom');
    expect(sideOf(layout, 'nope')).toBe('left');
    const top = createLayout([
      { id: 'banner', kind: 'view', area: 'top' },
      { id: 'e', kind: 'editor', area: 'center' },
    ]);
    expect(sideOf(addView(top, 'b', view('b'), 'banner'), 'banner')).toBe('top');
  });
});

describe('parseLayout', () => {
  it('round-trips a layout through JSON', () => {
    let layout = withViews(['a', 'explorer'], ['b', 'editor']);
    layout = setActive(floatView(layout, 'a', { x: 1, y: 2, width: 3, height: 4 }), 'b');
    expect(parseLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  });

  it('rejects data that is not a layout', () => {
    for (const bad of [
      null,
      5,
      {},
      { version: 2 },
      {
        version: 1,
        root: { kind: 'split', id: 'r', orientation: 'diagonal', children: [], weights: [] },
        modes: {},
        views: {},
      },
    ]) {
      expect(parseLayout(bad)).toBeNull();
    }
    expect(
      parseLayout({
        version: 1,
        root: { kind: 'mode', id: 'a' },
        modes: { a: { views: 'x' } },
        views: {},
      }),
    ).toBeNull();
    expect(
      parseLayout({
        version: 1,
        root: {
          kind: 'split',
          id: 'r',
          orientation: 'vertical',
          children: [{ kind: 'mode', id: 'a' }],
          weights: [],
        },
        modes: {},
        views: {},
      }),
    ).toBeNull();
  });

  it('drops dangling views and repairs selection, active view and missing fields', () => {
    const parsed = parseLayout({
      version: 1,
      root: {
        kind: 'split',
        id: ROOT_ID,
        orientation: 'horizontal',
        children: [{ kind: 'mode', id: 'editor' }],
        weights: [1],
      },
      modes: {
        editor: {
          id: 'editor',
          kind: 'editor',
          views: ['a', 'ghost', 7],
          selected: 'ghost',
          permanent: true,
        },
      },
      views: {
        a: { viewId: 'a', key: null },
        orphan: { viewId: 'o', key: null },
        bad: { key: null },
      },
      active: 'orphan',
      maximized: 4,
      known: ['a', 3],
    });
    expect(parsed?.modes['editor']?.views).toEqual(['a']);
    expect(parsed?.modes['editor']?.selected).toBe('a');
    expect(Object.keys(parsed?.views ?? {})).toEqual(['a']);
    expect(parsed?.active).toBeNull();
    expect(parsed?.maximized).toBeNull();
    expect(parsed?.known).toEqual(['a']);
    expect(parsed?.closedStates).toEqual({});
    expect(parsed?.nextId).toBe(1);
  });
});

function fail(): never {
  throw new Error('unexpected');
}
