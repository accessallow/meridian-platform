import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { actionsModule, ContextMenuService, provideMeridianActions } from '@meridian/actions';
import { coreModule, defineModule, memoryStorage } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { modeOf, ROOT_ID } from '../layout/layout';
import { provideMeridianWindows } from '../provide-windows';
import { registerViews } from '../view';
import { ViewContext } from '../view-context';
import { WindowManager } from '../window-manager';
import { windowsModule } from '../windows-module';
import { DockingService } from './docking';
import { Workspace } from './workspace';

@Component({
  selector: 'mp-sample-view',
  template: `<button class="inside">{{ context.displayName() }}</button>`,
})
class SampleView {
  readonly context = inject(ViewContext);
}

const component = () => SampleView;
const views = defineModule({
  id: 'sample',
  displayName: 'Sample',
  version: '1.0.0',
  layer: registerViews(
    {
      id: 's.a',
      component,
      mode: 'output',
      displayName: 'Alpha',
      icon: 'file',
      tooltip: 'The alpha view',
    },
    { id: 's.b', component, mode: 'output', displayName: 'Beta' },
    { id: 's.c', component, mode: 'output', displayName: 'Gamma', cloneable: true },
    { id: 's.doc', component, mode: 'editor', displayName: 'Doc', singleton: false },
    { id: 's.tool', component, mode: 'explorer', displayName: 'Tool' },
  ),
});

async function setup(): Promise<{
  windows: WindowManager;
  fixture: ComponentFixture<Workspace>;
  host: HTMLElement;
}> {
  await createTestPlatform({
    storage: memoryStorage(),
    modules: [coreModule, uiModule, actionsModule, windowsModule, views],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  document.body.appendChild(host);
  await fixture.whenStable();
  return { windows, fixture, host };
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

const tabs = (host: HTMLElement, mode: string) => [
  ...host.querySelectorAll<HTMLElement>(`[data-mode="${mode}"] [role="tab"]`),
];
const key = (target: Element, init: KeyboardEventInit) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

afterEach(() => {
  document.body.querySelectorAll('mp-workspace').forEach((el) => {
    el.remove();
  });
  TestBed.inject(ContextMenuService).close();
});

describe('Mode', () => {
  it('renders tabs and a panel with ARIA roles, icons, tooltips and the selected view', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    await windows.open('s.b');
    await settle(fixture);
    const [alpha, beta] = tabs(host, 'output');
    expect(host.querySelector('[data-mode="output"] [role="tablist"]')).not.toBeNull();
    expect([alpha?.getAttribute('aria-selected'), beta?.getAttribute('aria-selected')]).toEqual([
      'false',
      'true',
    ]);
    expect([alpha?.tabIndex, beta?.tabIndex]).toEqual([-1, 0]);
    expect(alpha?.getAttribute('title')).toBe('The alpha view');
    expect(alpha?.querySelector('mp-icon')?.getAttribute('data-icon')).toBe('file');
    const panel = host.querySelector('[data-mode="output"] [role="tabpanel"]');
    expect(panel?.getAttribute('aria-labelledby')).toBe(beta?.id);
    expect(panel?.textContent).toContain('Beta');
    expect(host.querySelector('[data-mode="output"]')?.classList.contains('active')).toBe(true);
  });

  it('shows the empty document area and documents with their modified marker and menu', async () => {
    const { windows, fixture, host } = await setup();
    expect(host.querySelector('[data-mode="editor"]')?.textContent).toContain(
      'No documents are open.',
    );
    await windows.open('s.doc', { key: 'one' });
    await windows.open('s.doc', { key: 'two' });
    windows.contextOf('s.doc:one')?.dirty.set(true);
    await settle(fixture);
    expect(tabs(host, 'editor')[0]?.querySelector('.dirty')?.getAttribute('aria-label')).toBe(
      'modified',
    );
    host.querySelector<HTMLElement>('[data-mode="editor"] button[aria-label="Documents"]')?.click();
    await settle(fixture);
    const items = [
      ...document.querySelectorAll<HTMLElement>(
        '.cdk-overlay-container [role="menu"][aria-label="Documents"] button',
      ),
    ];
    expect(items.map((b) => b.textContent.trim())).toEqual(['● Doc', 'Doc']);
    items[0]?.click();
    expect(windows.active()).toBe('s.doc:one');
  });

  it('selects tabs on click, maximises on double-click and closes on middle click or the close button', async () => {
    const { windows, fixture, host } = await setup();
    for (const id of ['s.a', 's.b', 's.c']) await windows.open(id);
    await settle(fixture);
    tabs(host, 'output')[0]?.click();
    expect(windows.active()).toBe('s.a');
    tabs(host, 'output')[0]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(windows.layout().maximized).toBe('output');
    await settle(fixture);
    expect(host.querySelector('mp-dock-node')).toBeNull();
    host.querySelector<HTMLElement>('[data-mode="output"] button[aria-label="Restore"]')?.click();
    expect(windows.layout().maximized).toBeNull();
    await settle(fixture);

    tabs(host, 'output')[1]?.dispatchEvent(
      new MouseEvent('auxclick', { bubbles: true, button: 1 }),
    );
    tabs(host, 'output')[0]?.dispatchEvent(
      new MouseEvent('auxclick', { bubbles: true, button: 2 }),
    );
    await settle(fixture);
    expect(windows.isOpen('s.b')).toBe(false);
    tabs(host, 'output')[0]?.querySelector<HTMLElement>('.close')?.click();
    await settle(fixture);
    expect(windows.isOpen('s.a')).toBe(false);
  });

  it('moves between tabs with the arrow keys, Home and End, and reorders with Alt+Shift+arrows', async () => {
    const { windows, fixture, host } = await setup();
    for (const id of ['s.a', 's.b', 's.c']) await windows.open(id);
    await settle(fixture);
    const focused = () => (document.activeElement as HTMLElement | null)?.dataset['view'];
    key(tabs(host, 'output')[2] ?? host, { key: 'ArrowRight' });
    await settle(fixture);
    expect(focused()).toBe('s.a');
    key(tabs(host, 'output')[0] ?? host, { key: 'ArrowLeft' });
    await settle(fixture);
    expect(focused()).toBe('s.c');
    key(tabs(host, 'output')[2] ?? host, { key: 'Home' });
    await settle(fixture);
    expect(windows.active()).toBe('s.a');
    key(tabs(host, 'output')[0] ?? host, { key: 'End' });
    await settle(fixture);
    expect(windows.active()).toBe('s.c');

    const tab = (id: string) => host.querySelector(`[role="tab"][data-view="${id}"]`) ?? host;
    key(tab('s.c'), { key: 'ArrowLeft', altKey: true, shiftKey: true });
    expect(windows.layout().modes['output']?.views).toEqual(['s.a', 's.c', 's.b']);
    await settle(fixture);
    key(tab('s.c'), { key: 'ArrowRight', altKey: true, shiftKey: true });
    expect(windows.layout().modes['output']?.views).toEqual(['s.a', 's.b', 's.c']);
    await settle(fixture);
    key(tabs(host, 'output')[0] ?? host, { key: 'x', ctrlKey: true });

    key(tabs(host, 'output')[0] ?? host, { key: 'Enter' });
    await settle(fixture);
    expect(windows.active()).toBe('s.a');
    expect(document.activeElement?.getAttribute('role')).toBe('tabpanel');
  });

  it('activates the view when the focus enters its panel', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    await windows.open('s.tool');
    await settle(fixture);
    host.querySelector<HTMLElement>('[data-mode="output"] .inside')?.focus();
    expect(windows.active()).toBe('s.a');
  });

  it('offers docking commands in the tab context menu', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    await windows.open('s.c');
    await windows.open('s.doc', { key: 'x' });
    await settle(fixture);
    const menu = async (tab: HTMLElement | undefined) => {
      tab?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      await settle(fixture);
      return [...document.querySelectorAll<HTMLElement>('.mp-context-menu [role="menu"] button')];
    };
    const labels = (items: HTMLElement[]) => items.map((b) => b.textContent.trim());

    expect(labels(await menu(tabs(host, 'output')[1]))).toEqual([
      'Close',
      'Close Others',
      'Close All',
      'Maximize',
      'Minimize',
      'Float',
      'Move To',
      'Split',
      'Clone',
    ]);
    (await menu(tabs(host, 'output')[1])).find((b) => b.textContent.includes('Clone'))?.click();
    await settle(fixture);
    expect(windows.instances().filter((i) => i.definition.id === 's.c')).toHaveLength(2);

    expect(labels(await menu(tabs(host, 'editor')[0]))).toContain('Close Document Windows');
    const float = (await menu(tabs(host, 'editor')[0])).find((b) =>
      b.textContent.includes('Float'),
    );
    float?.click();
    await settle(fixture);
    expect(windows.layout().modes[modeOf(windows.layout(), 's.doc:x') ?? '']?.kind).toBe(
      'floating',
    );

    const floatingTab =
      host.querySelector<HTMLElement>('mp-floating-window [role="tab"]') ?? undefined;
    expect(labels(await menu(floatingTab))).toContain('Dock');
    (await menu(floatingTab)).find((b) => b.textContent.includes('Dock'))?.click();
    await settle(fixture);
    expect(modeOf(windows.layout(), 's.doc:x')).toBe('editor');

    (await menu(tabs(host, 'output')[0])).find((b) => b.textContent.includes('Minimize'))?.click();
    await settle(fixture);
    expect(modeOf(windows.layout(), 's.a')).toBe('slide-bottom');
    (await menu(tabs(host, 'output')[0]))
      .find((b) => b.textContent.includes('Close Others'))
      ?.click();
    await settle(fixture);
    expect(windows.layout().modes['output']?.views).toHaveLength(1);
  });

  it('moves and splits from the tab context menu submenus', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    await windows.open('s.b');
    await settle(fixture);
    tabs(host, 'output')[1]?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await settle(fixture);
    [...document.querySelectorAll<HTMLElement>('.mp-context-menu button')]
      .find((b) => b.textContent.includes('Split'))
      ?.click();
    await settle(fixture);
    [...document.querySelectorAll<HTMLElement>('[role="menu"][aria-label="Split"] button')]
      .find((b) => b.textContent.includes('Split Right'))
      ?.click();
    expect(modeOf(windows.layout(), 's.b')).toMatch(/^mode-/);
    await settle(fixture);

    tabs(host, 'output')[0]?.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await settle(fixture);
    [...document.querySelectorAll<HTMLElement>('.mp-context-menu button')]
      .find((b) => b.textContent.includes('Move To'))
      ?.click();
    await settle(fixture);
    [...document.querySelectorAll<HTMLElement>('[role="menu"][aria-label="Move To"] button')]
      .find((b) => b.textContent.trim() === 'editor')
      ?.click();
    expect(modeOf(windows.layout(), 's.a')).toBe('editor');
  });

  it('minimises and maximises with the header buttons', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.tool');
    await settle(fixture);
    host
      .querySelector<HTMLElement>('[data-mode="explorer"] button[aria-label="Maximize"]')
      ?.click();
    expect(windows.layout().maximized).toBe('explorer');
    windows.toggleMaximize('explorer');
    await settle(fixture);
    host
      .querySelector<HTMLElement>('[data-mode="explorer"] button[aria-label="Minimize"]')
      ?.click();
    expect(modeOf(windows.layout(), 's.tool')).toBe('slide-left');
  });
});

describe('Workspace', () => {
  it('shows minimised views in side bars and slides them in and out', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.tool');
    windows.minimize('s.tool');
    await settle(fixture);
    const bar = host.querySelector('[role="toolbar"][aria-label="Minimized windows, left"]');
    const button = bar?.querySelector<HTMLElement>('button[data-view="s.tool"]');
    expect(button?.textContent.trim()).toBe('Tool');

    button?.click();
    await settle(fixture);
    const panel = host.querySelector<HTMLElement>('aside[aria-label="Tool"]');
    expect(panel?.classList.contains('slide-left')).toBe(true);
    expect(panel?.textContent).toContain('Tool');
    expect(button?.getAttribute('aria-pressed')).toBe('true');

    key(panel ?? host, { key: 'Escape' });
    await settle(fixture);
    expect(host.querySelector('aside')).toBeNull();

    button?.click();
    await settle(fixture);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    host
      .querySelector('aside')
      ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
    await settle(fixture);
    expect(windows.slidIn()).toBeNull();
    outside.remove();

    button?.click();
    await settle(fixture);
    host
      .querySelector('aside')
      ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: button }));
    host
      .querySelector('aside')
      ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    expect(windows.slidIn()).toBe('s.tool');
    button?.click();
    expect(windows.slidIn()).toBeNull();

    button?.click();
    await settle(fixture);
    host.querySelector<HTMLElement>('aside button[aria-label="Dock"]')?.click();
    expect(modeOf(windows.layout(), 's.tool')).toBe('explorer');
  });

  it('renders floating windows with their title and a dock button', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    windows.float('s.a', { x: 10, y: 20, width: 300, height: 200 });
    await settle(fixture);
    const floating = host.querySelector<HTMLElement>('mp-floating-window [role="dialog"]');
    expect(floating?.getAttribute('aria-label')).toBe('Alpha');
    expect(floating?.style.inlineSize).toBe('300px');
    floating?.querySelector<HTMLElement>('.title button[aria-label="Dock"]')?.click();
    expect(modeOf(windows.layout(), 's.a')).toBe('output');
  });

  it('draws the drop indicator for the docking target', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.a');
    await settle(fixture);
    const docking = fixture.debugElement.injector.get(DockingService);
    const content = host.querySelector<HTMLElement>('[data-mode="output"] [role="tabpanel"]');
    if (!content) throw new Error('no panel');
    vi.spyOn(content, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 200));
    docking.move({ x: 380, y: 100 });
    await settle(fixture);
    const indicator = host.querySelector<HTMLElement>('.drop-indicator');
    expect([indicator?.style.left, indicator?.style.width]).toEqual(['200px', '200px']);
    expect(docking.end()?.zone).toBe('right');
  });
});

describe('DockingService', () => {
  it('finds the center or the nearest edge of a mode, and nothing outside', () => {
    const docking = new DockingService();
    const element = document.createElement('div');
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 200, 100));
    const unregister = docking.register('m', element);

    expect(docking.targetAt({ x: 200, y: 150 })?.zone).toBe('center');
    expect(docking.targetAt({ x: 110, y: 150 })).toMatchObject({
      zone: 'left',
      rect: { left: 100, width: 100 },
    });
    expect(docking.targetAt({ x: 290, y: 150 })?.zone).toBe('right');
    expect(docking.targetAt({ x: 200, y: 105 })).toMatchObject({
      zone: 'top',
      rect: { top: 100, height: 50 },
    });
    expect(docking.targetAt({ x: 200, y: 195 })?.zone).toBe('bottom');
    expect(docking.targetAt({ x: 50, y: 50 })).toBeNull();

    docking.move({ x: 200, y: 150 });
    expect(docking.target()?.modeId).toBe('m');
    expect(docking.end()?.zone).toBe('center');
    expect(docking.target()).toBeNull();

    const other = document.createElement('div');
    docking.register('m', other)();
    unregister();
    expect(docking.targetAt({ x: 200, y: 150 })).toBeNull();
  });
});

describe('Splitter', () => {
  it('resizes with the keyboard and the pointer, and reports its position', async () => {
    const { windows, fixture, host } = await setup();
    await windows.open('s.tool');
    await windows.open('s.a');
    await settle(fixture);
    const splitter = host.querySelector<HTMLElement>(
      '[data-split="split-root"] > [role="separator"]',
    );
    if (!splitter) throw new Error('no splitter');
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');
    expect(splitter.getAttribute('aria-valuenow')).toBe('25');
    const weights = () => {
      const root = windows.layout().root;
      return root.kind === 'split' ? root.weights.map((w) => Number(w.toFixed(2))) : [];
    };

    key(splitter, { key: 'ArrowRight' });
    expect(weights()).toEqual([0.22, 0.58, 0.2]);
    key(splitter, { key: 'ArrowLeft' });
    key(splitter, { key: 'Home' });
    expect(weights()[0]).toBe(0.05);
    key(splitter, { key: 'End' });
    expect(weights()[1]).toBe(0.05);
    key(splitter, { key: 'x' });

    windows.setWeights(ROOT_ID, [0.2, 0.6, 0.2]);
    await settle(fixture);
    const container = splitter.parentElement;
    if (!container) throw new Error('no container');
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
    splitter.setPointerCapture = vi.fn();
    splitter.releasePointerCapture = vi.fn();
    splitter.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, clientX: 200, bubbles: true }),
    );
    splitter.dispatchEvent(new PointerEvent('pointermove', { clientX: 280 }));
    splitter.dispatchEvent(new PointerEvent('pointerup', { clientX: 280 }));
    splitter.dispatchEvent(new PointerEvent('pointermove', { clientX: 500 }));
    // 80px of 800px is 10% of the visible split (left + middle, 80% of the root).
    expect(weights()).toEqual([0.28, 0.52, 0.2]);
    splitter.dispatchEvent(new PointerEvent('pointerdown', { button: 2 }));
  });
});
