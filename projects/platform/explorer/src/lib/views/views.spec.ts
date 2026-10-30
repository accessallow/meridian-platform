import { Component, inject, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions } from '@meridian/actions';
import { coreModule, memoryStorage } from '@meridian/core';
import { Children, Node, nodesModule, property, propertySet } from '@meridian/nodes';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import { ExplorerManager } from '../explorer-manager';
import { explorerModule } from '../explorer-module';
import { ChoiceView } from './choice-view';
import { IconView } from './icon-view';
import { ListView } from './list-view';
import { OutlineColumn, OutlineView, sortNodes, TREE_COLUMN } from './outline-view';
import { flattenTree, isExpandable, isWithin, nodeKey } from './rows';

/** The element matching `selector`; fails the test if there is none. */
function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

/** `value`, failing the test if it is missing. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Missing value');
  return value;
}

function customer(name: string, revenue: number | null, since: Date | null = null) {
  return new Node({
    displayName: name,
    propertySets: [
      propertySet('main', 'Main', [
        property({ id: 'revenue', value: () => revenue }),
        property({ id: 'since', value: () => since, type: 'date' }),
      ]),
    ],
  });
}

const folder = (name: string, ...children: Node[]) =>
  new Node({ displayName: name, children: Children.array(...children) });
const leaf = (name: string) => new Node({ displayName: name });

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'revenue', displayName: 'Revenue' },
  { id: 'since', displayName: 'Since', sortable: false, width: '8em' },
];

@Component({
  selector: 'mp-test-views',
  imports: [OutlineView, ListView, IconView, ChoiceView],
  providers: [ExplorerManager],
  template: `
    <mp-outline-view label="Customers" [columns]="columns" />
    <mp-list-view label="List" />
    <mp-icon-view label="Icons" [tileWidth]="96" />
    <mp-choice-view label="Choose" />
  `,
})
class Host {
  readonly manager = inject(ExplorerManager);
  readonly columns = COLUMNS;
  readonly outline = viewChild.required(OutlineView);
}

async function setup(root: Node) {
  await createTestPlatform({
    storage: memoryStorage(),
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      nodesModule,
      windowsModule,
      dialogsModule,
      explorerModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const fixture = TestBed.createComponent(Host);
  const host = fixture.nativeElement as HTMLElement;
  document.body.appendChild(host);
  fixture.componentInstance.manager.setRootContext(root);
  await settle(fixture);
  return { fixture, host, manager: fixture.componentInstance.manager };
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

const key = (target: Element, init: KeyboardEventInit) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
const names = (nodes: readonly Node[]) => nodes.map((n) => n.displayName());

afterEach(() => {
  document.body.querySelectorAll('mp-test-views').forEach((el) => {
    el.remove();
  });
});

describe('OutlineView', () => {
  function customers() {
    return folder(
      'customers',
      customer('Beta', 50, new Date(2021, 0, 1)),
      customer('Acme', 300),
      customer('Gamma', null),
      customer('Delta', 120),
    );
  }

  it('renders a tree-grid with property columns', async () => {
    const { host } = await setup(customers());
    const grid = el(host, '[role="treegrid"]');
    expect(grid.getAttribute('aria-label')).toBe('Customers');
    expect(grid.getAttribute('aria-colcount')).toBe('3');
    const headers = [...grid.querySelectorAll('[role="columnheader"]')].map((h) =>
      h.textContent.trim(),
    );
    expect(headers).toEqual(['Name', 'Revenue', 'Since']);
    const beta = el(grid, '[data-node="Beta"]');
    expect(
      [...beta.querySelectorAll('[role="gridcell"]')].map((c) => c.textContent.trim()),
    ).toEqual(['Beta', '50', '2021-01-01']);
    expect(beta.getAttribute('aria-level')).toBe('2');
  });

  it('sorts by a column, cycling ascending, descending and unsorted', async () => {
    const { fixture, host } = await setup(customers());
    const order = () =>
      [...host.querySelectorAll('mp-outline-view [role="row"][data-node]')].map((r) =>
        r.getAttribute('data-node'),
      );
    const header = (i: number) =>
      host.querySelectorAll<HTMLElement>('mp-outline-view [role="columnheader"]')[i];
    header(1)?.querySelector('button')?.click();
    await settle(fixture);
    expect(order()).toEqual(['customers', 'Beta', 'Delta', 'Acme', 'Gamma']);
    expect(header(1)?.getAttribute('aria-sort')).toBe('ascending');
    header(1)?.querySelector('button')?.click();
    await settle(fixture);
    expect(order()).toEqual(['customers', 'Acme', 'Delta', 'Beta', 'Gamma']);
    header(1)?.querySelector('button')?.click();
    await settle(fixture);
    expect(order()).toEqual(['customers', 'Beta', 'Acme', 'Gamma', 'Delta']);
    expect(header(1)?.hasAttribute('aria-sort')).toBe(false);
    header(0)?.querySelector('button')?.click();
    await settle(fixture);
    expect(order()).toEqual(['customers', 'Acme', 'Beta', 'Delta', 'Gamma']);
    expect(header(2)?.querySelector('button')).toBeNull();
  });

  it('navigates and collapses like the tree view', async () => {
    const { fixture, host, manager } = await setup(customers());
    const grid = el(host, '[role="treegrid"]');
    grid.dispatchEvent(new FocusEvent('focus'));
    key(grid, { key: 'ArrowDown' });
    expect(names(manager.selectedNodes())).toEqual(['Beta']);
    const root = must(manager.rootContext());
    fixture.componentInstance.outline().collapse(root);
    await settle(fixture);
    expect(host.querySelectorAll('mp-outline-view [data-node]')).toHaveLength(1);
    fixture.componentInstance.outline().expand(root);
    await settle(fixture);
    expect(host.querySelectorAll('mp-outline-view [data-node]')).toHaveLength(5);
  });
});

describe('sortNodes', () => {
  it('sorts numbers, dates, booleans and text, with empty values last', () => {
    const dated = [
      customer('b', 1, new Date(2022, 0, 1)),
      customer('a', 2, new Date(2020, 0, 1)),
      customer('c', 3),
    ];
    expect(names(sortNodes(dated, { column: 'since', direction: 'ascending' }))).toEqual([
      'a',
      'b',
      'c',
    ]);
    const flags = ['x', 'y'].map(
      (name, i) =>
        new Node({
          displayName: name,
          propertySets: [propertySet('p', 'P', [property({ id: 'on', value: () => i === 0 })])],
        }),
    );
    expect(names(sortNodes(flags, { column: 'on', direction: 'descending' }))).toEqual(['x', 'y']);
    const text = [leaf('item 10'), leaf('item 9'), leaf('')];
    expect(names(sortNodes(text, { column: TREE_COLUMN, direction: 'ascending' }))).toEqual([
      'item 9',
      'item 10',
      '',
    ]);
    expect(
      names(sortNodes([leaf(''), leaf('')], { column: TREE_COLUMN, direction: 'ascending' })),
    ).toHaveLength(2);
  });
});

describe('ListView', () => {
  it('lists the explored context and explores into folders', async () => {
    const inner = folder('inner', leaf('deep'));
    const { fixture, host, manager } = await setup(folder('top', inner, leaf('file')));
    const list = el(host, 'mp-list-view [role="listbox"]');
    const options = () =>
      [...list.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim());
    expect(options()).toEqual(['inner', 'file']);
    const up = el(host, 'mp-list-view button') as HTMLButtonElement;
    expect(up.disabled).toBe(true);
    list.dispatchEvent(new FocusEvent('focus'));
    key(list, { key: 'ArrowDown' });
    key(list, { key: 'ArrowUp' });
    expect(names(manager.selectedNodes())).toEqual(['inner']);
    key(list, { key: 'Enter' });
    await settle(fixture);
    expect(options()).toEqual(['deep']);
    expect(manager.exploredContext()).toBe(inner);
    expect(host.querySelector('mp-list-view .mp-path-text')?.textContent).toBe('inner');
    key(list, { key: 'Backspace' });
    await settle(fixture);
    expect(options()).toEqual(['inner', 'file']);
    expect(names(manager.selectedNodes())).toEqual(['inner']);
    manager.setExploredContext(inner);
    await settle(fixture);
    expect(up.disabled).toBe(false);
    up.click();
    await settle(fixture);
    expect(manager.exploredContext()?.displayName()).toBe('top');
    key(list, { key: 'Backspace' });
    expect(manager.exploredContext()?.displayName()).toBe('top');
  });
});

describe('IconView', () => {
  it('moves through a grid of tiles in two dimensions', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(328);
    try {
      const nodes = ['a', 'b', 'c', 'd', 'e'].map(leaf);
      const { fixture, host, manager } = await setup(folder('grid', ...nodes));
      await settle(fixture);
      const grid = el(host, 'mp-icon-view [role="listbox"]');
      expect(grid.querySelectorAll('[role="option"]')).toHaveLength(5);
      grid.dispatchEvent(new FocusEvent('focus'));
      key(grid, { key: 'ArrowRight' });
      expect(names(manager.selectedNodes())).toEqual(['b']);
      key(grid, { key: 'ArrowDown' });
      expect(names(manager.selectedNodes())).toEqual(['e']);
      key(grid, { key: 'ArrowLeft' });
      expect(names(manager.selectedNodes())).toEqual(['d']);
      key(grid, { key: 'ArrowUp' });
      expect(names(manager.selectedNodes())).toEqual(['a']);
      key(grid, { key: 'ArrowUp' });
      expect(names(manager.selectedNodes())).toEqual(['a']);
    } finally {
      width.mockRestore();
    }
  });

  it('renders only the visible lines of a large folder', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(328);
    try {
      const many = Array.from({ length: 10_000 }, (_, i) => leaf(`item ${String(i)}`));
      const { fixture, host, manager } = await setup(folder('big', ...many));
      await settle(fixture);
      const grid = el(host, 'mp-icon-view [role="listbox"]');
      const tiles = () => grid.querySelectorAll('[role="option"]');
      expect(tiles().length).toBeGreaterThan(0);
      expect(tiles().length).toBeLessThan(100);
      // 3 tiles per line, 92 pixels per line.
      expect(el(grid, '.mp-spacer').style.height).toBe(`${String(3334 * 92 + 8)}px`);
      grid.dispatchEvent(new FocusEvent('focus'));
      key(grid, { key: 'End' });
      await settle(fixture);
      expect(names(manager.selectedNodes())).toEqual(['item 9999']);
      const active = grid.getAttribute('aria-activedescendant') ?? '';
      expect(host.querySelector(`#${active}`)?.textContent.trim()).toBe('item 9999');
      expect(tiles().length).toBeLessThan(100);
    } finally {
      width.mockRestore();
    }
  });
});

describe('ChoiceView', () => {
  it('selects the chosen child, unless vetoed', async () => {
    const { fixture, host, manager } = await setup(folder('root', leaf('one'), leaf('two')));
    const select = el(host, 'mp-choice-view select') as HTMLSelectElement;
    expect(host.querySelector('mp-choice-view label')?.textContent).toBe('Choose');
    expect([...select.options].map((o) => o.textContent)).toEqual(['', 'one', 'two']);
    const two = must(manager.rootContext()?.children.nodes()[1]);
    select.value = nodeKey(two);
    select.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(manager.selectedNodes()).toEqual([two]);
    expect(select.value).toBe(nodeKey(two));
    manager.addSelectionVeto(() => false);
    select.value = nodeKey(must(manager.rootContext()?.children.nodes()[0]));
    select.dispatchEvent(new Event('change'));
    expect(select.value).toBe(nodeKey(two));
  });
});

describe('rows', () => {
  it('flattens expanded nodes and knows what is expandable', () => {
    const child = leaf('child');
    const inner = folder('inner', child);
    const root = folder('root', inner);
    expect(flattenTree([root], new Set()).map((r) => r.node)).toEqual([root]);
    expect(flattenTree([root], new Set([root, inner])).map((r) => r.level)).toEqual([1, 2, 3]);
    expect(isExpandable(child)).toBe(false);
    expect(isExpandable(inner)).toBe(true);
    expect(isExpandable(folder('empty'))).toBe(false);
    expect(isWithin(child, root)).toBe(true);
    expect(isWithin(root, child)).toBe(false);
    expect(isWithin(null, root)).toBe(false);
    expect(nodeKey(child)).toBe(nodeKey(child));
    expect(nodeKey(child)).not.toBe(nodeKey(inner));
  });
});

describe('row views', () => {
  class Editable extends Node {
    dropped = 0;
    override canRename = () => true;
    override canCopy = () => true;
    override canCut = () => true;
    override canDrop = () => true;
    override drop() {
      this.dropped++;
    }
  }
  const editable = (name: string, ...children: Node[]) =>
    new Editable({
      displayName: name,
      ...(children.length ? { children: Children.array(...children) } : {}),
    });

  function dragEvent(type: string) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const data = { effectAllowed: '', dropEffect: '', setData: vi.fn() };
    Object.defineProperty(event, 'dataTransfer', { value: data });
    return { event, data };
  }

  it('handles the pointer, rename, drag and the keyboard menu in every view', async () => {
    const inner = editable('inner', editable('deep'));
    const file = editable('file');
    const root = editable('top', inner, file);
    const { fixture, host, manager } = await setup(root);
    const outline = el(host, 'mp-outline-view');
    const list = el(host, 'mp-list-view');
    const icons = el(host, 'mp-icon-view');
    const rowIn = (view: HTMLElement, name: string) => el(view, `[data-node="${name}"]`);

    for (const view of [outline, list, icons]) {
      rowIn(view, 'file').click();
      expect(manager.selectedNodes()).toEqual([file]);
      rowIn(view, 'file').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      rowIn(view, 'file').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
      const focusable = el(view, '[tabindex="0"]');
      key(focusable, { key: 'F10', shiftKey: true });
      focusable.dispatchEvent(new FocusEvent('focus'));
      manager.activeView()?.rename(file);
      await settle(fixture);
      const input = view.querySelector<HTMLInputElement>('input.mp-rename');
      if (view === icons) {
        expect(input).toBeNull();
        continue;
      }
      if (!input) throw new Error('No rename field');
      input.value = `file-${view.tagName}`;
      key(input, { key: 'Enter' });
      await settle(fixture);
      expect(file.displayName()).toBe(`file-${view.tagName}`);
      await file.setName('file');
      await settle(fixture);
    }

    rowIn(outline, 'inner').querySelector<HTMLElement>('.mp-twisty')?.click();
    await settle(fixture);
    expect(rowIn(outline, 'deep')).not.toBeNull();
    rowIn(outline, 'inner').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle(fixture);
    expect(outline.querySelector('[data-node="deep"]')).toBeNull();

    const start = dragEvent('dragstart');
    rowIn(outline, 'file').dispatchEvent(start.event);
    expect(start.data.effectAllowed).toBe('copyMove');
    expect(start.data.setData).toHaveBeenCalledWith('text/plain', 'file');
    const over = dragEvent('dragover');
    rowIn(outline, 'inner').dispatchEvent(over.event);
    expect(over.data.dropEffect).toBe('move');
    await settle(fixture);
    expect(rowIn(outline, 'inner').classList).toContain('mp-drop-into');
    rowIn(outline, 'inner').dispatchEvent(dragEvent('dragleave').event);
    rowIn(outline, 'inner').dispatchEvent(dragEvent('drop').event);
    expect(inner.dropped).toBe(1);
    rowIn(outline, 'file').dispatchEvent(dragEvent('dragend').event);

    const pinned = new Node({ displayName: 'pinned' });
    (root.children as ReturnType<typeof Children.array>).add([pinned]);
    await settle(fixture);
    const refused = dragEvent('dragstart');
    rowIn(outline, 'pinned').dispatchEvent(refused.event);
    expect(refused.event.defaultPrevented).toBe(true);
  });

  it('renders HTML display names and measures with ResizeObserver', async () => {
    const callbacks: (() => void)[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {
          // Observed.
        }
        disconnect = disconnect;
      },
    );
    try {
      const bold = new Node({ displayName: 'plain', htmlDisplayName: '<b>Bold</b> text' });
      const { fixture, host } = await setup(folder('root', bold));
      expect(host.querySelector('mp-outline-view .mp-node-text b')?.textContent).toBe('Bold');
      expect(callbacks.length).toBeGreaterThan(0);
      for (const callback of callbacks) callback();
      fixture.destroy();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
