import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AbstractLookup,
  coreModule,
  defineModule,
  GlobalContext,
  InstanceContent,
  LayerDefinition,
  mergeLayers,
} from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { defineAction, defineCallbackAction, registerActions, separator, submenu } from '../action';
import { ActionMap } from '../action-map';
import { actionsModule } from '../actions-module';
import { provideMeridianActions } from '../provide-actions';
import { ActionMenu } from './action-menu';
import { ActionToolbar } from './action-toolbar';
import { ContextMenuService, ContextMenuTrigger } from './context-menu';
import { MenuItem } from './menu-model';
import { TOOLBAR_ITEM_ATTRIBUTE } from './action-toolbar';

const ran: string[] = [];
const bold = signal(false);

const actions = [
  defineAction({
    id: 'p.new',
    category: 'File',
    displayName: '&New',
    icon: 'plus',
    keybinding: 'Ctrl+Alt+N',
    perform: () => void ran.push('new'),
  }),
  defineAction({
    id: 'p.bold',
    category: 'Format',
    displayName: '&Bold',
    icon: 'check',
    checked: () => bold(),
    perform: () => {
      bold.update((b) => !b);
      ran.push('bold');
    },
  }),
  defineAction({
    id: 'p.text',
    category: 'Format',
    displayName: 'Te&xt Only',
    perform: () => void ran.push('text'),
  }),
  defineCallbackAction({
    id: 'p.copy',
    key: 'copy',
    category: 'Edit',
    displayName: '&Copy',
    icon: 'copy',
  }),
];

const layer: LayerDefinition = mergeLayers(registerActions(...actions), {
  'Menu/Test': [
    { id: 'p.new', ref: 'Actions/File/p.new', position: 10 },
    { id: 'p.bold', ref: 'Actions/Format/p.bold', position: 20 },
    separator(30),
    { id: 'p.copy', ref: 'Actions/Edit/p.copy', position: 40 },
    submenu('More', '&More', 50),
  ],
  'Menu/Test/More': [{ id: 'p.text', ref: 'Actions/Format/p.text' }],
  'Toolbars/Test': [
    { id: 'p.new', ref: 'Actions/File/p.new', position: 10 },
    { id: 'p.bold', ref: 'Actions/Format/p.bold', position: 20 },
    separator(30),
    { id: 'p.copy', ref: 'Actions/Edit/p.copy', position: 40 },
    { id: 'p.text', ref: 'Actions/Format/p.text', position: 50 },
    submenu('More', 'More', 60, 'chevron-down'),
  ],
  'Toolbars/Test/More': [{ id: 'p.text', ref: 'Actions/Format/p.text' }],
});

async function setup() {
  ran.length = 0;
  bold.set(false);
  return createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      defineModule({ id: 'p', displayName: 'p', version: '1.0.0', layer }),
    ],
    providers: [provideMeridianActions({ isMac: false })],
  });
}

@Component({
  imports: [ActionMenu],
  template: `<mp-action-menu
    [folder]="folder()"
    [items]="items()"
    label="Test menu"
    (activated)="activations = activations + 1"
  />`,
})
class MenuHost {
  readonly folder = signal<string | null>('Menu/Test');
  readonly items = signal<readonly MenuItem[] | null>(null);
  activations = 0;
}

async function renderMenu() {
  const fixture = TestBed.createComponent(MenuHost);
  await fixture.whenStable();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

function element(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`No element matches ${selector}`);
  return found;
}

const buttons = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('button')];
const labelAndShortcut = (item: HTMLElement) => [
  item.querySelector('mp-mnemonic-label')?.textContent ?? '',
  item.querySelector('.mp-menu-shortcut')?.textContent.trim() ?? '',
];

describe('ActionMenu', () => {
  it('renders menu items with labels, mnemonics, shortcuts, checked and disabled state', async () => {
    await setup();
    const { host } = await renderMenu();
    expect(host.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Test menu');
    const items = buttons(host);
    expect(items.map(labelAndShortcut)).toEqual([
      ['New', 'Ctrl+Alt+N'],
      ['Bold', ''],
      ['Copy', ''],
      ['More', ''],
    ]);
    expect(items[0]?.querySelector('.mp-mnemonic')?.textContent).toBe('N');
    expect(items[1]?.getAttribute('role')).toBe('menuitemcheckbox');
    expect(items[1]?.getAttribute('aria-checked')).toBe('false');
    expect(items[2]?.getAttribute('aria-disabled')).toBe('true');
    expect(items[3]?.getAttribute('aria-haspopup')).toBe('menu');
    expect(host.querySelectorAll('[role="separator"]')).toHaveLength(1);
  });

  it('performs actions when items are chosen and reports the activation', async () => {
    await setup();
    const { fixture, host } = await renderMenu();
    buttons(host)[0]?.click();
    buttons(host)[1]?.click();
    await fixture.whenStable();
    expect(ran).toEqual(['new', 'bold']);
    expect(fixture.componentInstance.activations).toBe(2);
    expect(buttons(host)[1]?.getAttribute('aria-checked')).toBe('true');
  });

  it('enables callback items while the active view handles them', async () => {
    const test = await setup();
    const { fixture, host } = await renderMenu();
    const content = new InstanceContent();
    const map = new ActionMap();
    map.set('copy', { perform: () => void ran.push('copy') });
    content.add(map);
    test.inject(GlobalContext).setActiveLookup(new AbstractLookup(content));
    await fixture.whenStable();
    expect(buttons(host)[2]?.getAttribute('aria-disabled')).not.toBe('true');
    buttons(host)[2]?.click();
    expect(ran).toEqual(['copy']);
  });

  it('opens submenus from their folder', async () => {
    await setup();
    const { fixture, host } = await renderMenu();
    buttons(host)[3]?.click();
    await fixture.whenStable();
    const submenu = document.querySelector(
      '.cdk-overlay-container [role="menu"][aria-label="More"]',
    );
    expect(submenu?.textContent).toContain('Text Only');
  });

  it('keeps a submenu open when its item is clicked after hovering opened it', async () => {
    await setup();
    const { fixture, host } = await renderMenu();
    const more = buttons(host)[3];
    const submenu = () =>
      document.querySelector('.cdk-overlay-container [role="menu"][aria-label="More"]');
    more?.click();
    await fixture.whenStable();
    expect(submenu()).not.toBeNull();

    more?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    more?.click();
    await Promise.resolve();
    await fixture.whenStable();
    expect(submenu()).not.toBeNull();

    more?.click();
    await Promise.resolve();
    await fixture.whenStable();
    expect(submenu()).toBeNull();
  });

  it('renders given command items, with checkboxes and disabled ones', async () => {
    await setup();
    const { fixture, host } = await renderMenu();
    const run = vi.fn();
    fixture.componentInstance.folder.set(null);
    fixture.componentInstance.items.set([
      { kind: 'command', id: 'a', label: '&Alpha', shortcut: 'Ctrl+1', icon: 'save', run },
      { kind: 'command', id: 'b', label: 'Beta', checked: true, run },
      { kind: 'command', id: 'c', label: 'Gamma', disabled: true, run },
    ]);
    await fixture.whenStable();
    const items = buttons(host);
    expect(items.map(labelAndShortcut)).toEqual([
      ['Alpha', 'Ctrl+1'],
      ['Beta', ''],
      ['Gamma', ''],
    ]);
    expect(items[1]?.getAttribute('aria-checked')).toBe('true');
    items[0]?.click();
    items[1]?.click();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('is empty without a folder or items', async () => {
    await setup();
    const { fixture, host } = await renderMenu();
    fixture.componentInstance.folder.set(null);
    await fixture.whenStable();
    expect(buttons(host)).toEqual([]);
  });
});

@Component({
  imports: [ActionToolbar],
  template: `<mp-action-toolbar folder="Toolbars/Test" label="Test toolbar" />`,
})
class ToolbarHost {}

describe('ActionToolbar', () => {
  async function renderToolbar(): Promise<{
    fixture: ComponentFixture<ToolbarHost>;
    host: HTMLElement;
  }> {
    await setup();
    const fixture = TestBed.createComponent(ToolbarHost);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    return { fixture, host };
  }

  afterEach(() => {
    document.body.querySelectorAll('mp-action-toolbar').forEach((el) => el.parentElement?.remove());
  });

  it('renders icon buttons, toggle buttons, text buttons, separators and dropdowns', async () => {
    const { host } = await renderToolbar();
    expect(host.querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe('Test toolbar');
    const items = buttons(host);
    expect(items.map((b) => b.getAttribute('aria-label') ?? b.textContent.trim())).toEqual([
      'New',
      'Bold',
      'Copy',
      'Text Only',
      'More',
    ]);
    expect(items[0]?.getAttribute('title')).toBe('New (Ctrl+Alt+N)');
    expect(items[1]?.getAttribute('aria-pressed')).toBe('false');
    expect(items[2]?.disabled).toBe(true);
    expect(items[4]?.getAttribute('aria-haspopup')).toBe('menu');
    expect(host.querySelectorAll('[role="separator"]')).toHaveLength(1);
    expect(host.querySelectorAll(`[${TOOLBAR_ITEM_ATTRIBUTE}]`)).toHaveLength(5);
  });

  it('performs actions and reflects toggles', async () => {
    const { fixture, host } = await renderToolbar();
    buttons(host)[1]?.click();
    buttons(host)[3]?.click();
    await fixture.whenStable();
    expect(ran).toEqual(['bold', 'text']);
    expect(buttons(host)[1]?.getAttribute('aria-pressed')).toBe('true');
  });

  it('has a single tab stop and moves focus with the arrow keys, skipping disabled buttons', async () => {
    const { fixture, host } = await renderToolbar();
    const items = buttons(host);
    expect(items.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1, -1]);

    const key = (target: HTMLElement, k: string) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    items[0]?.focus();
    key(items[0] as HTMLElement, 'ArrowRight');
    expect(document.activeElement).toBe(items[1]);
    key(items[1] as HTMLElement, 'ArrowRight');
    expect(document.activeElement).toBe(items[3]);
    key(items[3] as HTMLElement, 'End');
    expect(document.activeElement).toBe(items[4]);
    key(items[4] as HTMLElement, 'ArrowRight');
    expect(document.activeElement).toBe(items[0]);
    key(items[0] as HTMLElement, 'ArrowLeft');
    expect(document.activeElement).toBe(items[4]);
    key(items[4] as HTMLElement, 'Home');
    expect(document.activeElement).toBe(items[0]);
    key(items[0] as HTMLElement, 'x');

    items[3]?.focus();
    await fixture.whenStable();
    expect(buttons(host).map((b) => b.tabIndex)).toEqual([-1, -1, -1, 0, -1]);
  });

  it('opens dropdown menus', async () => {
    const { fixture, host } = await renderToolbar();
    buttons(host)[4]?.click();
    await fixture.whenStable();
    expect(document.querySelector('.cdk-overlay-container [role="menu"]')?.textContent).toContain(
      'Text Only',
    );
  });
});

@Component({
  imports: [ContextMenuTrigger],
  template: `<div
    id="target"
    tabindex="0"
    [mpContextMenu]="source()"
    mpContextMenuLabel="Target actions"
  >
    x
  </div>`,
})
class ContextHost {
  readonly source = signal<string | null>('Menu/Test');
}

describe('context menus', () => {
  const openMenu = () => document.querySelector<HTMLElement>('.mp-context-menu [role="menu"]');

  afterEach(() => {
    TestBed.inject(ContextMenuService).close();
  });

  it('open on right click at the pointer, focus the first item and close when an item is chosen', async () => {
    await setup();
    const fixture = TestBed.createComponent(ContextHost);
    await fixture.whenStable();
    const target = element(fixture.nativeElement as HTMLElement, '#target');
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: 40,
      clientY: 50,
    });
    target.dispatchEvent(event);
    await fixture.whenStable();

    expect(event.defaultPrevented).toBe(true);
    expect(openMenu()?.getAttribute('aria-label')).toBe('Target actions');
    expect(TestBed.inject(ContextMenuService).isOpen).toBe(true);
    expect(document.activeElement?.textContent).toContain('New');

    buttons(openMenu() ?? document)[0]?.click();
    expect(ran).toEqual(['new']);
    expect(openMenu()).toBeNull();
    expect(document.activeElement).toBe(target);
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('open from the keyboard with Shift+F10 or the ContextMenu key, and close on Escape', async () => {
    await setup();
    const fixture = TestBed.createComponent(ContextHost);
    await fixture.whenStable();
    const target = element(fixture.nativeElement as HTMLElement, '#target');
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
    );
    expect(openMenu()).not.toBeNull();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(openMenu()).toBeNull();

    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true }),
    );
    expect(openMenu()).not.toBeNull();
  });

  it('do nothing without a source, and close on a click outside', async () => {
    await setup();
    const fixture = TestBed.createComponent(ContextHost);
    fixture.componentInstance.source.set(null);
    await fixture.whenStable();
    const target = element(fixture.nativeElement as HTMLElement, '#target');
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(openMenu()).toBeNull();

    const service = TestBed.inject(ContextMenuService);
    service.open({ x: 0, y: 0 }, [{ kind: 'command', id: 'x', label: 'X', run: () => undefined }]);
    expect(openMenu()?.textContent).toContain('X');
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    expect(service.isOpen).toBe(false);
  });
});
