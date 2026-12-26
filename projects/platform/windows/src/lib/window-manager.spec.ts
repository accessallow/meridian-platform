import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  provideMeridianActions,
  QuickSearchService,
} from '@meridian/actions';
import {
  coreModule,
  defineModule,
  LayerDefinition,
  Lookups,
  memoryStorage,
  mergeLayers,
  ModuleDescriptor,
  StorageService,
} from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { Workspace } from './components/workspace';
import { modeOf } from './layout/layout';
import { provideMeridianWindows } from './provide-windows';
import { registerViews } from './view';
import { ViewContext, ViewLifecycle } from './view-context';
import { WindowManager } from './window-manager';
import { windowsModule } from './windows-module';

const events: string[] = [];
const created = new Map<string, TestView>();
const vetoes = new Set<string>();

class Selection {
  constructor(readonly name: string) {}
}

@Component({
  selector: 'mp-test-view',
  template: `<p class="title">{{ context.displayName() }}</p>
    <input aria-label="field" />`,
})
class TestView implements ViewLifecycle {
  readonly context = inject(ViewContext);
  readonly count = signal(0);
  constructor() {
    created.set(this.context.instanceId, this);
  }
  onViewOpened(): void {
    events.push(`${this.context.instanceId} opened`);
  }
  onViewClosed(): void {
    events.push(`${this.context.instanceId} closed`);
  }
  onViewShowing(): void {
    events.push(`${this.context.instanceId} showing`);
  }
  onViewHidden(): void {
    events.push(`${this.context.instanceId} hidden`);
  }
  onViewActivated(): void {
    events.push(`${this.context.instanceId} activated`);
  }
  onViewDeactivated(): void {
    events.push(`${this.context.instanceId} deactivated`);
  }
  canClose(): boolean {
    return !vetoes.has(this.context.instanceId);
  }
  serializeState(): unknown {
    return { count: this.count() };
  }
  restoreState(state: unknown): void {
    this.count.set((state as { count: number }).count);
  }
}

const component = () => Promise.resolve(TestView);

const testViews: LayerDefinition = mergeLayers(
  registerViews(
    {
      id: 'test.tree',
      component,
      mode: 'explorer',
      displayName: 'Tree',
      icon: 'folder',
      openAtStartup: true,
      persistence: 'always',
    },
    { id: 'test.props', component, mode: 'properties', displayName: 'Props' },
    {
      id: 'test.doc',
      component,
      mode: 'editor',
      displayName: 'Document',
      singleton: false,
      cloneable: true,
    },
    {
      id: 'test.log',
      component,
      mode: 'output',
      displayName: 'Log',
      persistence: 'never',
      menuPath: null,
    },
    { id: 'test.fixed', component, mode: 'output', displayName: 'Fixed', closable: false },
    {
      id: 'test.broken',
      component: () => Promise.reject(new Error('offline')),
      mode: 'output',
      displayName: 'Broken',
    },
  ),
  {
    'Windows/Groups/debugging': [
      { id: 'test.log' },
      { id: 'test.props' },
      { id: 'test.fixed', attrs: { open: false } },
    ],
    'Windows/Roles': [
      { id: 'reports', attrs: { displayName: 'Reports', views: ['test.props'] } },
      {
        id: 'wide',
        attrs: { views: ['test.tree', { view: 'test.props', mode: 'editor' }] },
      },
    ],
  },
);

const testModule = defineModule({
  id: 'test.views',
  displayName: 'Test views',
  version: '1.0.0',
  layer: testViews,
});

async function setup(
  options: { storage?: StorageService; modules?: ModuleDescriptor[]; restore?: boolean } = {},
) {
  events.length = 0;
  vetoes.clear();
  created.clear();
  const test = await createTestPlatform({
    storage: options.storage ?? memoryStorage(),
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      windowsModule,
      testModule,
      ...(options.modules ?? []),
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const windows = test.inject(WindowManager);
  if (options.restore ?? true) await windows.restore();
  return { ...test, windows };
}

/** Renders the docking area so that views get created and shown. */
async function render() {
  const fixture = TestBed.createComponent(Workspace);
  await fixture.whenStable();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: { whenStable: () => Promise<unknown> }) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

describe('WindowManager', () => {
  describe('startup', () => {
    it('builds the default layout from the standard modes and opens the startup views', async () => {
      const { windows } = await setup();
      const layout = windows.layout();
      expect(Object.keys(layout.views)).toEqual(['test.tree']);
      expect(modeOf(layout, 'test.tree')).toBe('explorer');
      expect(layout.known).toContain('test.tree');
      expect(windows.active()).toBeNull();
      expect(windows.modes().map((m) => m.id)).toEqual([
        'editor',
        'explorer',
        'properties',
        'output',
        'navigator',
      ]);
      expect(windows.roles().map((r) => r.id)).toEqual(['default', 'reports', 'wide']);
    });

    it('reopens startup views only the first time', async () => {
      const storage = memoryStorage();
      const first = await setup({ storage });
      await first.windows.close('test.tree');
      await first.windows.flush();
      TestBed.resetTestingModule();
      const second = await setup({ storage });
      expect(second.windows.isOpen('test.tree')).toBe(false);
    });
  });

  describe('opening and closing', () => {
    it('opens singletons once and non-singletons per key, and warns about unknown views', async () => {
      const { windows, log } = await setup();
      expect(await windows.open('test.props')).toBe('test.props');
      expect(await windows.open('test.props')).toBe('test.props');
      expect(await windows.open('test.doc', { key: 'acme' })).toBe('test.doc:acme');
      expect(await windows.open('test.doc', { key: 'acme' })).toBe('test.doc:acme');
      const unnamed = await windows.open('test.doc');
      expect(unnamed).toMatch(/^test\.doc:new-/);
      expect(Object.keys(windows.layout().views)).toHaveLength(4);
      expect(await windows.open('test.nope')).toBeNull();
      expect(log.records().some((r) => r.message === 'There is no view "test.nope".')).toBe(true);
    });

    it('opens in another mode on request, and without activating', async () => {
      const { windows } = await setup();
      await windows.open('test.props', { mode: 'output', activate: false });
      expect(modeOf(windows.layout(), 'test.props')).toBe('output');
      expect(windows.active()).toBeNull();
      expect(windows.layout().modes['output']?.selected).toBe('test.props');
    });

    it('asks canClose, respects closable, and can force', async () => {
      const { windows } = await setup();
      const { fixture } = await render();
      await windows.open('test.props');
      await settle(fixture);
      vetoes.add('test.props');
      expect(await windows.close('test.props')).toBe(false);
      expect(windows.isOpen('test.props')).toBe(true);
      expect(await windows.close('test.props', { force: true })).toBe(true);
      expect(windows.isOpen('test.props')).toBe(false);

      await windows.open('test.fixed');
      expect(await windows.close('test.fixed')).toBe(false);
      expect(await windows.close('nothing')).toBe(false);
    });

    it('activates the previously active view when the active one closes', async () => {
      const { windows } = await setup();
      await windows.open('test.props');
      await windows.open('test.doc', { key: 'a' });
      expect(windows.active()).toBe('test.doc:a');
      await windows.close('test.doc:a');
      expect(windows.active()).toBe('test.props');
    });

    it('keeps the state of "always" views after closing, and restores it on reopening', async () => {
      const { windows } = await setup();
      const { fixture, host } = await render();
      await windows.open('test.tree');
      await settle(fixture);
      expect(host.querySelector('.title')?.textContent).toBe('Tree');
      const view = findView(fixture, 'test.tree');
      view.count.set(7);
      await windows.close('test.tree');
      expect(windows.layout().closedStates['test.tree']).toEqual({ count: 7 });
      await windows.open('test.tree');
      await settle(fixture);
      expect(findView(fixture, 'test.tree').count()).toBe(7);
    });

    it('closes all, others and documents', async () => {
      const { windows } = await setup();
      for (const key of ['a', 'b', 'c']) await windows.open('test.doc', { key });
      await windows.open('test.props');
      expect(await windows.closeOthers('test.doc:b')).toBe(true);
      expect(windows.isOpen('test.doc:a')).toBe(false);
      expect(windows.isOpen('test.doc:b')).toBe(true);
      await windows.open('test.doc', { key: 'd' });
      await windows.closeDocuments('test.doc:d');
      expect(windows.isOpen('test.doc:b')).toBe(false);
      expect(windows.isOpen('test.doc:d')).toBe(true);
      await windows.closeDocuments();
      expect(windows.isOpen('test.doc')).toBe(false);
      await windows.open('test.fixed');
      expect(await windows.closeAll()).toBe(false);
      expect(windows.instances().map((i) => i.instanceId)).toEqual(['test.fixed']);
    });

    it('clones cloneable views with their state', async () => {
      const { windows } = await setup();
      const { fixture } = await render();
      await windows.open('test.doc', { key: 'a', input: { id: 42 } });
      await settle(fixture);
      findView(fixture, 'test.doc:a').count.set(3);
      const clone = await windows.clone('test.doc:a');
      expect(clone).toMatch(/^test\.doc:clone-/);
      expect(windows.contextOf(clone ?? '')?.input).toEqual({ id: 42 });
      expect(windows.layout().views[clone ?? '']?.state).toEqual({ count: 3 });
      expect(await windows.clone('test.tree')).toBeNull();
      expect(await windows.clone('nothing')).toBeNull();
    });
  });

  describe('activation and the global context', () => {
    it('feeds the active view lookup into the global context', async () => {
      const { windows, globalContext } = await setup();
      await windows.open('test.props');
      const context = windows.contextOf('test.props');
      context?.lookupContent.add(new Selection('Acme'));
      context?.activatedNodes.set([new Selection('node')]);
      expect(globalContext.lookup.lookupAll(Selection).map((s) => s.name)).toEqual([
        'Acme',
        'node',
      ]);
      await windows.open('test.doc', { key: 'x' });
      expect(globalContext.lookup.lookupAll(Selection)).toEqual([]);
      windows.activate('test.props');
      expect(globalContext.lookup.lookup(Selection)?.name).toBe('Acme');
    });

    it('exposes the lookups of activated lookup providers', async () => {
      const { windows, globalContext } = await setup();
      await windows.open('test.props');
      const context = windows.contextOf('test.props');
      const customer = new Selection('customer');
      const node = { lookup: Lookups.fixed(customer) };
      context?.activatedNodes.set([node, new Selection('plain')]);
      expect(globalContext.lookup.lookupAll(Selection).map((s) => s.name)).toEqual([
        'customer',
        'plain',
      ]);
      expect(globalContext.lookup.lookup(Object)).toBe(node);
    });

    it('cycles through views in docking-area order', async () => {
      const { windows } = await setup();
      await windows.open('test.props');
      await windows.open('test.doc', { key: 'a' });
      windows.activate('test.tree');
      windows.cycle(1);
      expect(windows.active()).toBe('test.doc:a');
      windows.cycle(1);
      expect(windows.active()).toBe('test.props');
      windows.cycle(-1);
      expect(windows.active()).toBe('test.doc:a');
    });

    it('requests focus for activated views, once', async () => {
      const { windows } = await setup();
      await windows.open('test.props');
      expect(windows.pendingFocus()).toBe('test.props');
      windows.activate('test.tree');
      expect(windows.pendingFocus()).toBe('test.props');
      expect(windows.takeFocus('test.tree')).toBe(false);
      expect(windows.takeFocus('test.props')).toBe(true);
      expect(windows.pendingFocus()).toBeNull();
      windows.activate('nope');
      expect(windows.active()).toBe('test.tree');
    });
  });

  describe('docking', () => {
    it('moves, splits, minimises, floats, docks and maximises', async () => {
      const { windows } = await setup();
      await windows.open('test.doc', { key: 'a' });
      await windows.open('test.doc', { key: 'b' });
      windows.split('test.doc:b', 'editor', 'right');
      expect(modeOf(windows.layout(), 'test.doc:b')).toMatch(/^mode-/);
      windows.move('test.doc:b', 'editor', 0);
      expect(windows.layout().modes['editor']?.views).toEqual(['test.doc:b', 'test.doc:a']);

      windows.minimize('test.tree');
      expect(modeOf(windows.layout(), 'test.tree')).toBe('slide-left');
      windows.slide('test.tree');
      expect(windows.slidIn()).toBe('test.tree');
      expect(windows.showing().has('test.tree')).toBe(true);
      windows.slide(null);
      expect(windows.showing().has('test.tree')).toBe(false);
      windows.dock('test.tree');
      expect(modeOf(windows.layout(), 'test.tree')).toBe('explorer');

      windows.float('test.tree');
      const floating = modeOf(windows.layout(), 'test.tree') ?? '';
      expect(windows.layout().modes[floating]?.kind).toBe('floating');
      windows.setBounds(floating, { x: 5, y: 6, width: 200, height: 100 });
      expect(windows.layout().modes[floating]?.bounds).toEqual({
        x: 5,
        y: 6,
        width: 200,
        height: 100,
      });
      windows.dock('test.tree');

      windows.activate('test.doc:a');
      windows.toggleMaximize();
      expect(windows.layout().maximized).toBe('editor');
      expect(windows.showing().has('test.tree')).toBe(false);
      windows.activate('test.tree');
      expect(windows.layout().maximized).toBeNull();
      windows.toggleMaximize('editor');
      windows.toggleMaximize('editor');
      expect(windows.layout().maximized).toBeNull();
    });

    it('resizes splits', async () => {
      const { windows } = await setup();
      windows.setWeights('split-root', [1, 1, 2]);
      const root = windows.layout().root;
      expect(root.kind === 'split' && root.weights.map((w) => Number(w.toFixed(2)))).toEqual([
        0.25, 0.25, 0.5,
      ]);
      windows.resize('split-root', ['split-left', 'split-middle'], [1, 3]);
      const resized = windows.layout().root;
      expect(resized.kind === 'split' && resized.weights.map((w) => Number(w.toFixed(3)))).toEqual([
        0.125, 0.375, 0.5,
      ]);
    });
  });

  describe('minimised views', () => {
    it('slide in while the mouse rests on their button, and out when it leaves, unless used', async () => {
      const { windows } = await setup();
      const { fixture, host } = await render();
      windows.minimize('test.tree');
      windows.activate('test.doc');
      await settle(fixture);
      const button = host.querySelector<HTMLElement>('.slide-button[data-view="test.tree"]');
      if (!button) throw new Error('No button for the minimised view');
      const pointer = (target: Element, type: string, pointerType = 'mouse') => {
        const event = new Event(type);
        Object.defineProperty(event, 'pointerType', { value: pointerType });
        target.dispatchEvent(event);
      };
      const panel = () => host.querySelector('.slide-panel');
      vi.useFakeTimers();
      try {
        // Touch has no hover.
        pointer(button, 'pointerenter', 'touch');
        vi.advanceTimersByTime(1000);
        expect(windows.slidIn()).toBeNull();

        // Resting slides it in without activating it; leaving slides it out.
        pointer(button, 'pointerenter');
        vi.advanceTimersByTime(299);
        expect(windows.slidIn()).toBeNull();
        vi.advanceTimersByTime(1);
        expect(windows.slidIn()).toBe('test.tree');
        expect(windows.active()).not.toBe('test.tree');
        pointer(button, 'pointerleave');
        vi.advanceTimersByTime(500);
        expect(windows.slidIn()).toBeNull();

        // Moving from the button onto the panel keeps it.
        pointer(button, 'pointerenter');
        vi.advanceTimersByTime(300);
        TestBed.tick();
        pointer(button, 'pointerleave');
        const shown = panel();
        if (!shown) throw new Error('No slide panel');
        pointer(shown, 'pointerenter');
        vi.advanceTimersByTime(1000);
        expect(windows.slidIn()).toBe('test.tree');

        // Focusing it keeps it after the pointer leaves, and activates it.
        shown.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        expect(windows.active()).toBe('test.tree');
        pointer(shown, 'pointerleave');
        vi.advanceTimersByTime(1000);
        expect(windows.slidIn()).toBe('test.tree');

        // A view slid in by a click is not replaced by resting on another button; a click on a
        // peeked view keeps and activates it.
        windows.slide(null);
        windows.activate('test.doc');
        pointer(button, 'pointerenter');
        vi.advanceTimersByTime(300);
        button.click();
        expect(windows.slidIn()).toBe('test.tree');
        expect(windows.active()).toBe('test.tree');
        pointer(button, 'pointerleave');
        vi.advanceTimersByTime(1000);
        expect(windows.slidIn()).toBe('test.tree');
        button.click();
        expect(windows.slidIn()).toBeNull();

        // Leaving before the delay cancels it.
        pointer(button, 'pointerenter');
        pointer(button, 'pointerleave');
        vi.advanceTimersByTime(1000);
        expect(windows.slidIn()).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('floating windows', () => {
    it('move with the arrow keys and resize with Shift, within limits, and say so', async () => {
      const { windows } = await setup();
      const { fixture, host } = await render();
      windows.float('test.tree', { x: 15, y: 20, width: 300, height: 200 });
      await settle(fixture);
      const mode = modeOf(windows.layout(), 'test.tree') ?? '';
      const bounds = () => windows.layout().modes[mode]?.bounds;
      const button = host.querySelector<HTMLButtonElement>(
        `[data-floating="${mode}"] button[aria-label="Move or Resize"]`,
      );
      if (!button) throw new Error('No Move or Resize button');
      const press = (key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
          ...init,
        });
        button.dispatchEvent(event);
        return event;
      };

      expect(press('ArrowRight').defaultPrevented).toBe(true);
      expect(bounds()).toEqual({ x: 25, y: 20, width: 300, height: 200 });
      press('ArrowDown', { ctrlKey: true });
      expect(bounds()).toEqual({ x: 25, y: 21, width: 300, height: 200 });
      press('ArrowLeft');
      press('ArrowLeft');
      press('ArrowLeft');
      press('ArrowUp');
      press('ArrowUp');
      press('ArrowUp');
      expect(bounds()).toEqual({ x: 0, y: 0, width: 300, height: 200 });
      press('ArrowRight', { shiftKey: true });
      press('ArrowDown', { shiftKey: true });
      expect(bounds()).toEqual({ x: 0, y: 0, width: 310, height: 210 });
      for (let i = 0; i < 30; i++) press('ArrowLeft', { shiftKey: true });
      for (let i = 0; i < 30; i++) press('ArrowUp', { shiftKey: true });
      expect(bounds()).toEqual({ x: 0, y: 0, width: 160, height: 100 });
      await settle(fixture);
      expect(host.querySelector(`[data-floating="${mode}"] [aria-live]`)?.textContent).toBe(
        'Size 160 by 100',
      );
      expect(press('Enter').defaultPrevented).toBe(false);
      expect(press('ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);

      // Inside a docking area of 400 by 300, the window stays in it.
      const area = host
        .querySelector<HTMLElement>(`[data-floating="${mode}"]`)
        ?.closest('mp-floating-window')?.parentElement;
      if (!area) throw new Error('No docking area');
      vi.spyOn(area, 'clientWidth', 'get').mockReturnValue(400);
      vi.spyOn(area, 'clientHeight', 'get').mockReturnValue(300);
      for (let i = 0; i < 40; i++) press('ArrowRight');
      expect(bounds()?.x).toBe(240);
      for (let i = 0; i < 40; i++) press('ArrowDown', { shiftKey: true });
      expect(bounds()?.height).toBe(300);
    });
  });

  describe('views and their components', () => {
    it('creates components lazily, runs lifecycle hooks in order, and keeps components when moved', async () => {
      const { windows } = await setup();
      const { fixture, host } = await render();
      await settle(fixture);
      expect(events).toEqual(['test.tree opened', 'test.tree showing']);

      events.length = 0;
      await windows.open('test.props', { activate: false });
      await windows.open('test.fixed', { activate: false });
      await settle(fixture);
      // Modes render in layout order: output (middle column) before properties (right column).
      expect(events).toEqual([
        'test.fixed opened',
        'test.fixed showing',
        'test.props opened',
        'test.props showing',
      ]);

      events.length = 0;
      windows.activate('test.props');
      await settle(fixture);
      expect(events).toEqual(['test.props activated']);

      events.length = 0;
      const before = findView(fixture, 'test.props');
      windows.move('test.props', 'output');
      await settle(fixture);
      expect(findView(fixture, 'test.props')).toBe(before);
      // Its old mode disappeared, yet the component lives on, rendered in its new mode.
      expect(host.querySelector('[data-mode="properties"]')).toBeNull();
      expect(host.querySelector('[data-mode="output"] mp-test-view .title')?.textContent).toBe(
        'Props',
      );
      // It is selected in output, so the tab it covers is hidden.
      expect(events).toEqual(['test.fixed hidden']);

      events.length = 0;
      await windows.close('test.props');
      expect(events).toEqual(['test.props deactivated', 'test.props hidden', 'test.props closed']);
    });

    it('does not create views that have never been shown', async () => {
      const { windows } = await setup();
      const { fixture } = await render();
      await windows.open('test.log', { activate: false });
      await windows.open('test.fixed', { activate: false });
      await settle(fixture);
      expect(events.some((e) => e.startsWith('test.log'))).toBe(false);
      windows.select('test.log');
      await settle(fixture);
      expect(events).toContain('test.log opened');
    });

    it('reports a view whose component cannot be loaded', async () => {
      const { windows, log } = await setup();
      const { fixture, host } = await render();
      await windows.open('test.broken');
      await settle(fixture);
      expect(host.textContent).toContain('This view could not be loaded.');
      expect(log.records().some((r) => r.message === 'Cannot load view "test.broken".')).toBe(true);
    });

    it('gives views a context with title, icon, dirty flag, undo/redo and lookup', async () => {
      const { windows, inject: get } = await setup();
      await windows.open('test.tree');
      const context = windows.contextOf('test.tree');
      if (!context) throw new Error('no context');
      expect([
        context.displayName(),
        context.icon(),
        context.tooltip(),
        context.key,
        context.viewId,
      ]).toEqual(['Tree', 'folder', '', null, 'test.tree']);
      context.displayName.set('Customers');
      context.dirty.set(true);
      expect(windows.instances()[0]?.context.displayName()).toBe('Customers');
      expect(context.active()).toBe(true);

      const actions = get(ActionService);
      const undo = actions.find('meridian.undo')?.action;
      if (!undo) throw new Error('no undo action');
      expect(actions.state(undo).enabled()).toBe(false);
      let undone = 0;
      context.undoRedo.set({
        canUndo: () => true,
        canRedo: () => false,
        undo: () => {
          undone++;
        },
        redo: () => undefined,
      });
      expect(actions.state(undo).enabled()).toBe(true);
      await actions.perform(undo);
      expect(undone).toBe(1);
      expect(await actions.perform('meridian.redo')).toBe(false);

      context.setLookup(null);
      context.requestActive();
      expect(await context.close()).toBe(true);
      expect(windows.isOpen('test.tree')).toBe(false);
    });

    it('closes the active view with the Close action', async () => {
      const { windows, inject: get } = await setup();
      const actions = get(ActionService);
      expect(await actions.perform('meridian.close')).toBe(false);
      await windows.open('test.props');
      expect(await actions.perform('meridian.close')).toBe(true);
      expect(windows.isOpen('test.props')).toBe(false);
      await windows.open('test.fixed');
      expect(await actions.perform('meridian.close')).toBe(false);
    });
  });

  describe('persistence', () => {
    it('restores the layout, active view and view state in a new session, without "never" views', async () => {
      const storage = memoryStorage();
      const first = await setup({ storage });
      const { fixture } = await render();
      await first.windows.open('test.doc', { key: 'a' });
      await first.windows.open('test.log');
      await first.windows.open('test.props');
      first.windows.split('test.props', 'editor', 'bottom');
      await settle(fixture);
      findView(fixture, 'test.props').count.set(9);
      await first.windows.flush();
      fixture.destroy();

      TestBed.resetTestingModule();
      const second = await setup({ storage });
      const layout = second.windows.layout();
      expect(Object.keys(layout.views).sort()).toEqual(['test.doc:a', 'test.props', 'test.tree']);
      expect(modeOf(layout, 'test.props')).toMatch(/^mode-/);
      expect(layout.views['test.props']?.state).toEqual({ count: 9 });
      expect(second.windows.active()).toBe('test.props');
    });

    it('keeps the state of view parts next to the view state, and saves when a part changes', async () => {
      const storage = memoryStorage();
      const first = await setup({ storage });
      const { fixture } = await render();
      await first.windows.open('test.props');
      await settle(fixture);
      const view = findView(fixture, 'test.props');
      view.count.set(4);
      const part = { value: ['a'] };
      const handle = view.context.persistPart('tree', {
        save: () => part.value,
        restore: () => undefined,
      });
      await first.windows.flush();
      const set = vi.spyOn(storage, 'set');
      part.value = ['a', 'b'];
      handle.changed();
      await vi.waitFor(() => {
        expect(set).toHaveBeenCalledWith('meridian.windows', 'layout:default', expect.anything());
      });
      handle.dispose();
      part.value = ['ignored'];
      await first.windows.flush();
      fixture.destroy();

      TestBed.resetTestingModule();
      const second = await setup({ storage });
      const again = await render();
      await settle(again.fixture);
      const restored = findView(again.fixture, 'test.props');
      expect(restored.count()).toBe(4);
      const seen: { state?: unknown } = {};
      restored.context.persistPart('tree', {
        save: () => seen.state,
        restore: (state) => (seen.state = state),
      });
      expect(seen.state).toEqual(['a', 'b']);
      restored.context.persistPart('other', {
        save: () => null,
        restore: () => {
          throw new Error('nothing was saved under this key');
        },
      });
      expect(second.windows.isOpen('test.props')).toBe(true);
    });

    it('shows the saved title, tooltip and icon and offers the saved state before a view is created', async () => {
      const storage = memoryStorage();
      const first = await setup({ storage });
      const { fixture } = await render();
      await first.windows.open('test.doc', { key: 'a' });
      await settle(fixture);
      await first.windows.open('test.doc', { key: 'b' });
      await settle(fixture);
      const a = created.get('test.doc:a');
      if (!a) throw new Error('No view a');
      a.context.displayName.set('notes.txt');
      a.context.tooltip.set('/notes.txt');
      a.context.icon.set(null);
      a.count.set(3);
      a.context.persistPart('part', { save: () => 'kept', restore: () => undefined });
      expect(first.windows.savedState('test.doc:a')).toEqual({ count: 3 });
      await first.windows.flush();
      fixture.destroy();

      TestBed.resetTestingModule();
      const second = await setup({ storage });
      // Document b is the selected tab, so a has no component until it is shown.
      expect(created.has('test.doc:a')).toBe(false);
      const context = second.windows.contextOf('test.doc:a');
      expect(context?.displayName()).toBe('notes.txt');
      expect(context?.tooltip()).toBe('/notes.txt');
      expect(context?.icon()).toBeNull();
      expect(second.windows.savedState('test.doc:a')).toEqual({ count: 3 });
      expect(second.windows.contextOf('test.doc:b')?.displayName()).toBe('Document');
      // Only what differs from the definition is kept.
      expect(second.windows.layout().views['test.doc:b']?.presentation).toBeUndefined();
      expect(second.windows.savedState('test.missing')).toBeUndefined();
    });

    it('saves after a short delay', async () => {
      vi.useFakeTimers();
      try {
        const storage = memoryStorage();
        const { windows } = await setup({ storage });
        await windows.open('test.props');
        await vi.advanceTimersByTimeAsync(400);
        const saved = (await storage.get('meridian.windows', 'layout:default')) as
          { views: Record<string, unknown> } | undefined;
        expect(Object.keys(saved?.views ?? {})).toContain('test.props');
        expect(await storage.get('meridian.windows', 'role')).toBe('default');
      } finally {
        vi.useRealTimers();
      }
    });

    it('starts from the default layout when the stored one is unusable or unreadable', async () => {
      const storage = memoryStorage();
      await storage.set('meridian.windows', 'layout:default', { version: 99 });
      const { windows } = await setup({ storage });
      expect(windows.isOpen('test.tree')).toBe(true);

      TestBed.resetTestingModule();
      const broken = memoryStorage();
      vi.spyOn(broken, 'get').mockRejectedValue(new Error('disk'));
      vi.spyOn(broken, 'set').mockRejectedValue(new Error('full'));
      const other = await setup({ storage: broken });
      await other.windows.open('test.props');
      await other.windows.flush();
      await other.windows.flush();
      const errors = other.log
        .records()
        .filter((r) => r.source === 'meridian.windows')
        .map((r) => r.message);
      expect(errors).toContain('Cannot load the window layout.');
    });
  });

  describe('groups, roles and reset', () => {
    it('opens a group and closes only the views it opened', async () => {
      const { windows } = await setup();
      await windows.open('test.props');
      await windows.openGroup('debugging');
      expect(windows.isOpen('test.log')).toBe(true);
      expect(windows.isOpen('test.fixed')).toBe(false);
      expect(await windows.closeGroup('debugging')).toBe(true);
      expect(windows.isOpen('test.log')).toBe(false);
      expect(windows.isOpen('test.props')).toBe(true);
    });

    it('switches roles, each with its own layout', async () => {
      const storage = memoryStorage();
      const { windows } = await setup({ storage });
      await windows.open('test.doc', { key: 'a' });
      await windows.setRole('reports');
      expect(windows.role()).toBe('reports');
      expect(Object.keys(windows.layout().views)).toEqual(['test.props']);
      await windows.open('test.log');
      await windows.setRole('default');
      expect(Object.keys(windows.layout().views).sort()).toEqual(['test.doc:a', 'test.tree']);
      await windows.setRole('default');
      await windows.setRole('reports');
      expect(Object.keys(windows.layout().views)).toEqual(['test.props']);
      await windows.flush();
      expect(await storage.get('meridian.windows', 'role')).toBe('reports');
    });

    it('puts a view where the role wants it, and only there', async () => {
      const { windows } = await setup();
      await windows.setRole('wide');
      expect(modeOf(windows.layout(), 'test.tree')).toBe('explorer');
      expect(modeOf(windows.layout(), 'test.props')).toBe('editor');
      await windows.close('test.props');
      await windows.reset();
      expect(modeOf(windows.layout(), 'test.props')).toBe('editor');
      await windows.setRole('default');
      await windows.open('test.props');
      expect(modeOf(windows.layout(), 'test.props')).toBe('properties');
    });

    it('resets to the default layout, keeping documents', async () => {
      const { windows } = await setup();
      await windows.open('test.doc', { key: 'a' });
      await windows.open('test.props');
      await windows.close('test.tree');
      windows.minimize('test.props');
      await windows.reset();
      expect(Object.keys(windows.layout().views).sort()).toEqual(['test.doc:a', 'test.tree']);
      expect(modeOf(windows.layout(), 'test.doc:a')).toBe('editor');
    });
  });

  describe('modules', () => {
    const extra = defineModule({
      id: 'test.extra',
      displayName: 'Extra',
      version: '1.0.0',
      enabledByDefault: false,
      layer: mergeLayers(
        registerViews({
          id: 'test.extraView',
          component,
          mode: 'reports',
          displayName: 'Extra',
          openAtStartup: true,
        }),
        {
          'Windows/Modes': [
            { id: 'reports', attrs: { kind: 'view', area: 'right', displayName: 'Reports' } },
          ],
        },
      ),
    });

    it('opens startup views and adds modes of modules enabled later, and closes their views on disable', async () => {
      const { windows, modules } = await setup({ modules: [extra] });
      await modules.enable('test.extra');
      await vi.waitFor(() => {
        expect(windows.isOpen('test.extraView')).toBe(true);
      });
      expect(modeOf(windows.layout(), 'test.extraView')).toBe('reports');
      await modules.disable('test.extra');
      expect(windows.isOpen('test.extraView')).toBe(false);
    });

    it('lets a view veto disabling its module', async () => {
      const { windows, modules } = await setup({ modules: [extra] });
      const { fixture } = await render();
      await modules.enable('test.extra');
      await vi.waitFor(() => {
        expect(windows.isOpen('test.extraView')).toBe(true);
      });
      windows.select('test.extraView');
      await settle(fixture);
      vetoes.add('test.extraView');
      expect((await modules.disable('test.extra')).applied).toBe(false);
      vetoes.clear();
      expect((await modules.disable('test.extra')).applied).toBe(true);
    });

    it('drops views whose module disappeared without asking', async () => {
      const { windows, registry } = await setup();
      await windows.open('test.props');
      registry.removeLayer('test.views');
      await vi.waitFor(() => {
        expect(windows.isOpen('test.props')).toBe(false);
      });
    });
  });

  describe('actions and Quick Search', () => {
    it('adds an open action for each view to the Window menu', async () => {
      const { windows, inject: get } = await setup();
      const actions = get(ActionService);
      expect(await actions.perform('window.test.props')).toBe(true);
      expect(windows.isOpen('test.props')).toBe(true);
      expect(get(ActionService).find('window.test.log')).not.toBeNull();
    });

    it('window actions maximise, minimise, float, dock, cycle and reset', async () => {
      const { windows, inject: get } = await setup();
      const actions = get(ActionService);
      await windows.open('test.props');
      await actions.perform('meridian.windows.maximize');
      expect(windows.layout().maximized).toBe('properties');
      await actions.perform('meridian.windows.maximize');
      await actions.perform('meridian.windows.minimize');
      expect(modeOf(windows.layout(), 'test.props')).toBe('slide-right');
      await actions.perform('meridian.windows.dock');
      expect(modeOf(windows.layout(), 'test.props')).toBe('properties');
      await actions.perform('meridian.windows.float');
      expect(windows.layout().modes[modeOf(windows.layout(), 'test.props') ?? '']?.kind).toBe(
        'floating',
      );
      await actions.perform('meridian.windows.dock');
      await windows.open('test.doc', { key: 'a' });
      await windows.open('test.doc', { key: 'b' });
      await actions.perform('meridian.windows.closeOtherDocuments');
      expect(windows.isOpen('test.doc:a')).toBe(false);
      await actions.perform('meridian.windows.next');
      await actions.perform('meridian.windows.previous');
      await actions.perform('meridian.windows.closeAllDocuments');
      expect(windows.isOpen('test.doc')).toBe(false);
      await actions.perform('meridian.windows.reset');
      expect(windows.isOpen('test.props')).toBe(false);
    });

    it('lists roles in a dynamic menu', async () => {
      const { windows, inject: get } = await setup();
      const { MenuModel } = await import('@meridian/actions');
      const model = get(MenuModel);
      const roles = model
        .items('Menu/Window')()
        .find((i) => i.kind === 'submenu' && i.id.endsWith('meridian.windows.roles'));
      const items = roles?.kind === 'submenu' ? (roles.items?.() ?? []) : [];
      expect(
        items.map((i) => (i.kind === 'command' ? `${i.label}:${String(i.checked)}` : i.kind)),
      ).toEqual(['Default:true', 'Reports:false', 'wide:false']);
      const reports = items[1];
      if (reports?.kind === 'command') await reports.run();
      expect(windows.role()).toBe('reports');
    });

    it('finds open windows and registered views with Quick Search', async () => {
      const { windows, inject: get } = await setup();
      const search = get(QuickSearchService);
      const [group] = await search.search('tre', { providers: ['windows'] });
      expect(group?.items.map((i) => i.id)).toEqual(['open:test.tree']);
      const [views] = await search.search('props', { providers: ['windows'] });
      expect(views?.items.map((i) => i.id)).toEqual(['view:test.props']);
      await views?.items[0]?.run();
      expect(windows.isOpen('test.props')).toBe(true);
      windows.activate('test.props');
      const [again] = await search.search('tree', { providers: ['windows'] });
      await again?.items[0]?.run();
      expect(windows.active()).toBe('test.tree');
    });
  });
});

/** The live component of a view instance (the most recently created one). */
function findView(_fixture: unknown, instanceId: string): TestView {
  const view = created.get(instanceId);
  if (!view) throw new Error(`View ${instanceId} has not been created`);
  return view;
}
