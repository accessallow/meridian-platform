import { Component, inject, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  actionPath,
  actionsModule,
  ContextMenuService,
  defineAction,
  provideMeridianActions,
  registerActions,
} from '@meridian/actions';
import { coreModule, defineModule, memoryStorage, StatusDisplayer } from '@meridian/core';
import {
  ChildFactory,
  Children,
  Node,
  nodesModule,
  NodeTransfer,
  property,
  propertySet,
} from '@meridian/nodes';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  openViewActionId,
  provideMeridianWindows,
  registerViews,
  WindowManager,
  windowsModule,
  Workspace,
} from '@meridian/windows';
import { ExplorerManager } from '../explorer-manager';
import { explorerModule } from '../explorer-module';
import { NodeActions } from '../node-actions';
import { TreeView } from './tree-view';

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

const opened: string[] = [];
const openAction = defineAction({
  id: 'test.open',
  category: 'Test',
  displayName: 'Open',
  perform: () => {
    opened.push('open');
  },
});
const otherAction = defineAction({
  id: 'test.other',
  category: 'Test',
  displayName: 'Other',
  perform: () => undefined,
});
const testModule = defineModule({
  id: 'test.tree',
  displayName: 'Test',
  version: '1.0.0',
  dependencies: { 'meridian.actions': '^0.1.0' },
  layer: {
    ...registerActions(openAction, otherAction),
    'Test/Menu': [{ id: 'other', ref: actionPath(otherAction) }],
  },
});

/** A folder that accepts drops and can be renamed. */
class Folder extends Node {
  dropped: { transfer: NodeTransfer; index: number | undefined }[] = [];
  constructor(
    name: string,
    children: Node[],
    private readonly accepts = true,
  ) {
    super({ displayName: name, children: Children.array(...children) });
  }
  override canRename = () => true;
  override setName(name: string) {
    if (name === 'bad') throw new Error('Invalid name');
    return super.setName(name);
  }
  override canCopy = () => true;
  override canCut = () => true;
  override canDrop = () => this.accepts;
  override drop(transfer: NodeTransfer, index?: number) {
    this.dropped.push({ transfer, index });
  }
}

const leaf = (name: string, options: { preferred?: boolean; actions?: boolean } = {}) =>
  new (class extends Node {
    override canCopy = () => true;
    override canCut = () => name !== 'pinned';
  })({
    displayName: name,
    ...(options.preferred ? { preferredAction: 'test.open' } : {}),
    ...(options.actions
      ? { actions: ['test.open', null, 'test.missing', { folder: 'Test/Menu' }] }
      : {}),
  });

@Component({
  selector: 'mp-test-host',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `<mp-tree-view label="Fruit" [rootVisible]="rootVisible()" />`,
})
class Host {
  readonly manager = inject(ExplorerManager);
  readonly rootVisible = signal(true);
  readonly tree = viewChild.required(TreeView);
}

async function setup(root: Node, rootVisible = true) {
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
      testModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const fixture = TestBed.createComponent(Host);
  const host = fixture.nativeElement as HTMLElement;
  document.body.appendChild(host);
  fixture.componentInstance.rootVisible.set(rootVisible);
  fixture.componentInstance.manager.setRootContext(root);
  await settle(fixture);
  const tree = el(host, '[role="tree"]');
  return { fixture, host, tree, manager: fixture.componentInstance.manager };
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

const rows = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('[role="treeitem"]')];
const texts = (host: HTMLElement) => rows(host).map((r) => r.textContent.trim());
const key = (target: Element, init: KeyboardEventInit) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
const names = (nodes: readonly Node[]) => nodes.map((n) => n.displayName());
const row = (host: HTMLElement, name: string) => {
  const found = host.querySelector<HTMLElement>(`[data-node="${name}"]`);
  if (!found) throw new Error(`No row ${name}`);
  return found;
};

function fruit() {
  const citrus = new Folder('citrus', [leaf('lemon'), leaf('lime')]);
  const berries = new Folder('berries', [leaf('blueberry'), leaf('banana'), leaf('cherry')]);
  const root = new Folder('fruit', [citrus, berries, leaf('apple', { preferred: true })]);
  return { root, citrus, berries };
}

afterEach(() => {
  TestBed.inject(ContextMenuService).close();
  document.body.querySelectorAll('mp-test-host').forEach((el) => {
    el.remove();
  });
  opened.length = 0;
});

describe('TreeView', () => {
  it('renders an ARIA tree with the root expanded', async () => {
    const { host, tree } = await setup(fruit().root);
    expect(tree.getAttribute('aria-label')).toBe('Fruit');
    expect(tree.getAttribute('aria-multiselectable')).toBe('true');
    expect(texts(host)).toEqual(['fruit', 'citrus', 'berries', 'apple']);
    const citrus = row(host, 'citrus');
    expect(citrus.getAttribute('aria-level')).toBe('2');
    expect(citrus.getAttribute('aria-posinset')).toBe('1');
    expect(citrus.getAttribute('aria-setsize')).toBe('3');
    expect(citrus.getAttribute('aria-expanded')).toBe('false');
    expect(row(host, 'apple').hasAttribute('aria-expanded')).toBe(false);
    expect(row(host, 'fruit').getAttribute('aria-expanded')).toBe('true');
  });

  it('can hide the root', async () => {
    const { host } = await setup(fruit().root, false);
    expect(texts(host)).toEqual(['citrus', 'berries', 'apple']);
    expect(row(host, 'citrus').getAttribute('aria-level')).toBe('1');
  });

  it('moves, expands and collapses with the arrow keys', async () => {
    const { fixture, host, tree, manager } = await setup(fruit().root);
    tree.dispatchEvent(new FocusEvent('focus'));
    await settle(fixture);
    expect(tree.getAttribute('aria-activedescendant')).toBe(row(host, 'fruit').id);
    key(tree, { key: 'ArrowDown' });
    await settle(fixture);
    expect(names(manager.selectedNodes())).toEqual(['citrus']);
    expect(tree.getAttribute('aria-activedescendant')).toBe(row(host, 'citrus').id);
    key(tree, { key: 'ArrowRight' });
    await settle(fixture);
    expect(texts(host)).toEqual(['fruit', 'citrus', 'lemon', 'lime', 'berries', 'apple']);
    key(tree, { key: 'ArrowRight' });
    expect(names(manager.selectedNodes())).toEqual(['lemon']);
    key(tree, { key: 'ArrowLeft' });
    expect(names(manager.selectedNodes())).toEqual(['citrus']);
    key(tree, { key: 'ArrowLeft' });
    await settle(fixture);
    expect(texts(host)).toEqual(['fruit', 'citrus', 'berries', 'apple']);
    key(tree, { key: 'End' });
    expect(names(manager.selectedNodes())).toEqual(['apple']);
    key(tree, { key: 'Home' });
    expect(names(manager.selectedNodes())).toEqual(['fruit']);
    key(tree, { key: 'ArrowUp' });
    expect(names(manager.selectedNodes())).toEqual(['fruit']);
    key(tree, { key: 'PageDown' });
    expect(names(manager.selectedNodes())).toEqual(['apple']);
    key(tree, { key: 'PageUp' });
    expect(names(manager.selectedNodes())).toEqual(['fruit']);
    key(tree, { key: 'ArrowRight' });
    expect(names(manager.selectedNodes())).toEqual(['citrus']);
  });

  it('extends and toggles the selection', async () => {
    const { tree, manager } = await setup(fruit().root);
    tree.dispatchEvent(new FocusEvent('focus'));
    key(tree, { key: 'ArrowDown' });
    key(tree, { key: 'ArrowDown', shiftKey: true });
    key(tree, { key: 'ArrowDown', shiftKey: true });
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries', 'apple']);
    key(tree, { key: 'ArrowUp', shiftKey: true });
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries']);
    key(tree, { key: 'Home', ctrlKey: true });
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries']);
    key(tree, { key: ' ', ctrlKey: true });
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries', 'fruit']);
    key(tree, { key: ' ', ctrlKey: true });
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries']);
    key(tree, { key: ' ' });
    expect(names(manager.selectedNodes())).toEqual(['fruit']);
  });

  it('selects with the mouse', async () => {
    const { host, manager } = await setup(fruit().root);
    row(host, 'citrus').click();
    row(host, 'apple').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'berries', 'apple']);
    row(host, 'berries').dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    expect(names(manager.selectedNodes())).toEqual(['citrus', 'apple']);
    row(host, 'fruit').click();
    expect(names(manager.selectedNodes())).toEqual(['fruit']);
  });

  it('expands with the twisty without selecting', async () => {
    const { fixture, host, manager } = await setup(fruit().root);
    row(host, 'berries').querySelector<HTMLElement>('.mp-twisty')?.click();
    await settle(fixture);
    expect(texts(host)).toContain('cherry');
    expect(manager.selectedNodes()).toEqual([]);
  });

  it('finds nodes by typing their name', async () => {
    const { fixture, tree, manager, host } = await setup(fruit().root);
    fixture.componentInstance.tree().expand(must(manager.rootContext()?.children.nodes()[1]));
    await settle(fixture);
    expect(texts(host)).toContain('banana');
    tree.dispatchEvent(new FocusEvent('focus'));
    key(tree, { key: 'b' });
    expect(names(manager.selectedNodes())).toEqual(['berries']);
    key(tree, { key: 'a' });
    expect(names(manager.selectedNodes())).toEqual(['banana']);
    key(tree, { key: 'x' });
    expect(names(manager.selectedNodes())).toEqual(['banana']);
  });

  it('runs the preferred action on Enter and double-click, and toggles folders', async () => {
    const { fixture, host, tree, manager } = await setup(fruit().root);
    row(host, 'apple').click();
    tree.dispatchEvent(new FocusEvent('focus'));
    key(tree, { key: 'Enter' });
    await settle(fixture);
    expect(opened).toEqual(['open']);
    row(host, 'citrus').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle(fixture);
    expect(texts(host)).toContain('lemon');
    expect(names(manager.selectedNodes())).toEqual(['apple']);
  });

  it('collapsing moves the focus out of the collapsed folder', async () => {
    const { fixture, host, tree, manager } = await setup(fruit().root);
    const view = fixture.componentInstance.tree();
    const citrus = must(manager.rootContext()?.children.nodes()[0]);
    view.expand(citrus);
    await settle(fixture);
    row(host, 'lime').click();
    view.collapse(citrus);
    await settle(fixture);
    expect(view.isExpanded(citrus)).toBe(false);
    expect(tree.getAttribute('aria-activedescendant')).toBe(row(host, 'citrus').id);
  });

  it('expands everything', async () => {
    const { fixture, host } = await setup(fruit().root);
    await fixture.componentInstance.tree().expandAll();
    await settle(fixture);
    expect(texts(host)).toHaveLength(9);
  });

  it('shows "Please wait…" while children load, and loading failures', async () => {
    const pending: { resolve?: (keys: string[]) => void; reject?: (e: unknown) => void } = {};
    class Slow extends ChildFactory<string> {
      createKeys() {
        return new Promise<string[]>((resolve, reject) => {
          pending.resolve = resolve;
          pending.reject = reject;
        });
      }
      createNode(key: string) {
        return leaf(key);
      }
    }
    const factory = new Slow();
    const slow = new Node({
      displayName: 'slow',
      children: Children.create(factory, { async: true }),
    });
    const { fixture, host } = await setup(new Folder('root', [slow]));
    fixture.componentInstance.tree().expand(slow);
    await settle(fixture);
    expect(texts(host)).toEqual(['root', 'slow', 'Please wait…']);
    pending.resolve?.(['x', 'y']);
    await settle(fixture);
    expect(texts(host)).toEqual(['root', 'slow', 'x', 'y']);
    factory.refresh();
    pending.reject?.(new Error('offline'));
    await settle(fixture);
    expect(texts(host)).toEqual(['root', 'slow', 'Could not load the contents.']);
  });

  it('renders only the visible part of a large tree', async () => {
    const many = Array.from({ length: 10_000 }, (_, i) => leaf(`item ${String(i)}`));
    const { fixture, host, tree, manager } = await setup(new Folder('big', many));
    expect(rows(host).length).toBeLessThan(60);
    tree.dispatchEvent(new FocusEvent('focus'));
    key(tree, { key: 'End' });
    await settle(fixture);
    expect(names(manager.selectedNodes())).toEqual(['item 9999']);
    const active = tree.getAttribute('aria-activedescendant') ?? '';
    expect(host.querySelector(`#${active}`)?.textContent.trim()).toBe('item 9999');
    expect(rows(host).length).toBeLessThan(60);
  });

  it('renames in place', async () => {
    const { fixture, host, root } = await (async () => {
      const f = fruit();
      return { ...(await setup(f.root)), root: f.root };
    })();
    const citrus = root.children.nodes()[0] as Folder;
    fixture.componentInstance.tree().rename(citrus);
    await settle(fixture);
    const input = host.querySelector<HTMLInputElement>('input.mp-rename');
    if (!input) throw new Error('no input');
    expect(input.value).toBe('citrus');
    input.value = 'oranges';
    key(input, { key: 'Enter' });
    await settle(fixture);
    expect(citrus.displayName()).toBe('oranges');
    expect(host.querySelector('input.mp-rename')).toBeNull();

    fixture.componentInstance.tree().rename(citrus);
    await settle(fixture);
    const second = host.querySelector<HTMLInputElement>('input.mp-rename');
    if (!second) throw new Error('no input');
    second.value = 'ignored';
    key(second, { key: 'Escape' });
    await settle(fixture);
    expect(citrus.displayName()).toBe('oranges');

    fixture.componentInstance.tree().rename(citrus);
    await settle(fixture);
    const third = host.querySelector<HTMLInputElement>('input.mp-rename');
    if (!third) throw new Error('no input');
    third.value = 'bad';
    third.dispatchEvent(new FocusEvent('blur'));
    await settle(fixture);
    expect(citrus.displayName()).toBe('oranges');
    expect(TestBed.inject(StatusDisplayer).text()).toBe('Could not rename. Invalid name');

    fixture.componentInstance.tree().rename(leaf('not shown'));
    await settle(fixture);
    expect(host.querySelector('input.mp-rename')).toBeNull();
  });

  it('opens the context menu of the selection', async () => {
    const f = fruit();
    const withActions = leaf('menu', { actions: true });
    const plain = new Node({ displayName: 'plain' });
    (f.root.children as ReturnType<typeof Children.array>).add([withActions, plain]);
    const { fixture, host, tree } = await setup(f.root);
    const menus = TestBed.inject(ContextMenuService);
    row(host, 'plain').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    expect(menus.isOpen).toBe(false);
    row(host, 'menu').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }),
    );
    await settle(fixture);
    expect(menus.isOpen).toBe(true);
    const labels = [...document.querySelectorAll('.mp-context-menu [role="menuitem"]')].map((m) =>
      m.textContent.trim(),
    );
    expect(labels.map((l) => l.replace(/Ctrl.*$/, ''))).toEqual(['Open', 'Other', 'Cut', 'Copy']);
    menus.close();
    key(tree, { key: 'F10', shiftKey: true });
    await settle(fixture);
    expect(menus.isOpen).toBe(true);
  });

  it('drags nodes onto folders and between siblings', async () => {
    const f = fruit();
    const { fixture, host } = await setup(f.root);
    const drag = (type: string, target: HTMLElement, init: { ctrlKey?: boolean } = {}) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'ctrlKey', { value: init.ctrlKey ?? false });
      Object.defineProperty(event, 'clientY', { value: 0 });
      target.dispatchEvent(event);
      return event;
    };
    expect(row(host, 'apple').getAttribute('draggable')).toBe('true');
    drag('dragstart', row(host, 'apple'));
    const over = drag('dragover', row(host, 'berries'));
    await settle(fixture);
    expect(over.defaultPrevented).toBe(true);
    expect(row(host, 'berries').classList).toContain('mp-drop-into');
    drag('dragleave', row(host, 'berries'));
    drag('drop', row(host, 'berries'));
    await settle(fixture);
    expect(f.berries.dropped[0]?.transfer).toEqual({
      nodes: [f.root.children.nodes()[2]],
      operation: 'move',
    });
    expect(f.berries.dropped[0]?.index).toBeUndefined();

    // Onto a leaf: beside it, in its parent, copying with Ctrl.
    drag('dragstart', row(host, 'apple'));
    drag('dragover', row(host, 'citrus'));
    drag('drop', row(host, 'apple'), { ctrlKey: true });
    expect(f.root.dropped[0]?.index).toBe(3);
    expect(f.root.dropped[0]?.transfer.operation).toBe('copy');

    // Not into itself.
    drag('dragstart', row(host, 'citrus'));
    const self = drag('dragover', row(host, 'citrus'));
    expect(self.defaultPrevented).toBe(false);
    drag('dragend', row(host, 'citrus'));
    const after = drag('dragover', row(host, 'berries'));
    expect(after.defaultPrevented).toBe(false);
  });
});

/** The tree a {@link FruitView} shows; each session builds a new one, as a reload would. */
let fruitTree = fruit();

@Component({
  selector: 'mp-test-fruit-view',
  imports: [TreeView],
  providers: [ExplorerManager],
  template: `<mp-tree-view label="Fruit" />`,
})
class FruitView {
  constructor() {
    inject(ExplorerManager).setRootContext(fruitTree.root);
  }
}

const fruitViews = defineModule({
  id: 'test.fruitViews',
  displayName: 'Fruit views',
  version: '1.0.0',
  dependencies: { 'meridian.windows': '^0.1.0' },
  layer: registerViews({
    id: 'test.fruit',
    component: () => Promise.resolve(FruitView),
    mode: 'explorer',
    displayName: 'Fruit',
    openAtStartup: true,
  }),
});

describe('TreeView in a window-system view', () => {
  async function session(storage: ReturnType<typeof memoryStorage>, tree = fruit()) {
    fruitTree = tree;
    const test = await createTestPlatform({
      storage,
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        nodesModule,
        windowsModule,
        dialogsModule,
        explorerModule,
        fruitViews,
      ],
      providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
    });
    const windows = test.inject(WindowManager);
    await windows.restore();
    const fixture = TestBed.createComponent(Workspace);
    await settle(fixture);
    return { windows, fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('keeps the expanded nodes across a reload, by name', async () => {
    const storage = memoryStorage();
    const first = await session(storage);
    expect(texts(first.host)).toEqual(['fruit', 'citrus', 'berries', 'apple']);
    row(first.host, 'berries').querySelector<HTMLElement>('.mp-twisty')?.click();
    await settle(first.fixture);
    expect(texts(first.host)).toContain('cherry');
    await first.windows.flush();
    first.fixture.destroy();

    TestBed.resetTestingModule();
    const second = await session(storage);
    expect(texts(second.host)).toEqual([
      'fruit',
      'citrus',
      'berries',
      'blueberry',
      'banana',
      'cherry',
      'apple',
    ]);
    expect(row(second.host, 'berries').getAttribute('aria-expanded')).toBe('true');
    expect(row(second.host, 'citrus').getAttribute('aria-expanded')).toBe('false');
    second.fixture.destroy();
  });

  it('saves the new path when an expanded node is renamed', async () => {
    const storage = memoryStorage();
    const tree = fruit();
    const first = await session(storage, tree);
    row(first.host, 'berries').querySelector<HTMLElement>('.mp-twisty')?.click();
    await settle(first.fixture);
    await first.windows.flush();
    // Nothing but the rename changes: the layout must still be saved, after the usual delay.
    tree.berries.name.set('soft fruit');
    await settle(first.fixture);
    await new Promise((resolve) => setTimeout(resolve, 400));
    first.fixture.destroy();

    TestBed.resetTestingModule();
    const renamed = fruit();
    renamed.berries.name.set('soft fruit');
    const second = await session(storage, renamed);
    expect(texts(second.host)).toContain('cherry');
    second.fixture.destroy();
  });

  it('skips saved nodes that no longer exist', async () => {
    const storage = memoryStorage();
    const first = await session(storage);
    row(first.host, 'citrus').querySelector<HTMLElement>('.mp-twisty')?.click();
    await settle(first.fixture);
    await first.windows.flush();
    first.fixture.destroy();

    TestBed.resetTestingModule();
    const renamed = fruit();
    renamed.citrus.name.set('oranges');
    const second = await session(storage, renamed);
    expect(texts(second.host)).toEqual(['fruit', 'citrus', 'berries', 'apple']);
    second.fixture.destroy();
  });
});

describe('NodeActions', () => {
  it('offers the actions all selected nodes share', async () => {
    await setup(fruit().root);
    const nodeActions = TestBed.inject(NodeActions);
    const a = leaf('a', { actions: true });
    const b = new Node({ actions: ['test.open'] });
    expect(nodeActions.menuItems([]).length).toBe(0);
    expect(nodeActions.menuItems([a]).map((i) => i.id)).toEqual([
      'test.open',
      'separator-1',
      'Test/Menu/other',
      'separator-4',
      'meridian.cut',
      'meridian.copy',
    ]);
    expect(nodeActions.menuItems([a, b]).map((i) => i.id)).toEqual(['test.open']);
    expect(nodeActions.menuItems([new Node({ actions: [openAction] })])[0]?.id).toBe('test.open');
    expect(await nodeActions.performPreferred(new Node({ preferredAction: openAction }))).toBe(
      true,
    );
    expect(await nodeActions.performPreferred(new Node())).toBe(false);
  });

  it('ends every menu with the standard actions that apply, each once', async () => {
    await setup(fruit().root);
    const nodeActions = TestBed.inject(NodeActions);
    const ids = (nodes: readonly Node[]) =>
      nodeActions.menuItems(nodes).map((i) => (i.kind === 'separator' ? '|' : i.id));
    expect(ids([new Node()])).toEqual([]);

    const folder = fruit().citrus;
    expect(ids([folder])).toEqual([
      'meridian.cut',
      'meridian.copy',
      '|',
      'meridian.rename',
      '|',
      'meridian.refresh',
    ]);
    // Rename and Refresh are for one node; Cut and Copy for any number.
    expect(ids([folder, fruit().berries])).toEqual(['meridian.cut', 'meridian.copy']);

    const described = new (class extends Node {
      override canDestroy = () => true;
    })({
      actions: ['meridian.delete', null, 'test.open'],
      propertySets: [
        propertySet('p', 'P', [property({ id: 'x', displayName: 'X', value: () => 1 })]),
      ],
    });
    expect(ids([described])).toEqual([
      'meridian.delete',
      '|',
      'test.open',
      '|',
      openViewActionId('meridian.properties'),
    ]);
  });
});
