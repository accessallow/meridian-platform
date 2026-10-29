import { Component, inject, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import {
  capability,
  coreModule,
  defineModule,
  GlobalContext,
  InstanceContent,
  AbstractLookup,
  Lookups,
  memoryStorage,
  StatusDisplayer,
} from '@meridian/core';
import { Children, Node, NodeClipboard, nodesModule, NodeTransfer } from '@meridian/nodes';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  provideMeridianWindows,
  registerViews,
  WindowManager,
  windowsModule,
  Workspace,
} from '@meridian/windows';
import { ExplorerManager, explorerLookup } from './explorer-manager';
import { explorerModule } from './explorer-module';
import { navigatorPanels } from './standard-views/navigator';

/** The element matching `selector`; fails the test if there is none. */
function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

class Customer {
  constructor(readonly name: string) {}
}

/** A node that can be deleted, copied, cut and pasted into. */
class Item extends Node {
  received: NodeTransfer[] = [];
  constructor(
    name: string,
    readonly items: Node[] = [],
    private readonly editable = true,
  ) {
    super({
      displayName: name,
      lookup: Lookups.fixed(new Customer(name)),
      children: items.length ? Children.array(...items) : Children.LEAF,
    });
  }
  override canDestroy = () => this.editable;
  override canCopy = () => this.editable;
  override canCut = () => this.editable;
  override canRename = () => this.editable;
  override canDrop = () => this.editable;
  override drop(transfer: NodeTransfer) {
    if (this.name() === 'broken') throw new Error('Full');
    this.received.push(transfer);
  }
}

@Component({
  selector: 'mp-test-explorer',
  template: `<p>explorer</p>`,
  providers: [ExplorerManager],
})
class TestExplorer {
  readonly manager = inject(ExplorerManager);
}

@Component({
  selector: 'mp-test-panel',
  template: `<p class="panel">{{ names() }}</p>`,
})
class CustomerPanel {
  readonly context = input.required<readonly Customer[]>();
  names() {
    return this.context()
      .map((c) => c.name)
      .join(',');
  }
}

@Component({ selector: 'mp-test-panel-b', template: `<p class="panel-b">B</p>` })
class OtherPanel {
  readonly context = input.required<readonly unknown[]>();
}

const CustomerToken = capability<Customer>('test.Customer');

const testModule = defineModule({
  id: 'test.explorer',
  displayName: 'Test',
  version: '1.0.0',
  dependencies: { 'meridian.explorer': '^0.1.0' },
  layer: {
    ...registerViews(
      { id: 'test.explorer', component: () => TestExplorer, mode: 'explorer', displayName: 'Ex' },
      { id: 'test.other', component: () => TestExplorer, mode: 'editor', displayName: 'Other' },
    ),
    ...navigatorPanels(
      {
        id: 'customers',
        contextType: 'test.Customer',
        displayName: 'Customers',
        position: 100,
        component: () => CustomerPanel,
      },
      {
        id: 'other',
        contextType: 'test.Customer',
        displayName: 'Other',
        position: 500,
        component: () => Promise.resolve(OtherPanel),
      },
    ),
  },
});

async function setup() {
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
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  const fixture: ComponentFixture<Workspace> = TestBed.createComponent(Workspace);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await windows.open('test.explorer');
  await settle(fixture);
  const ref = await windows.componentFor('test.explorer');
  const manager = (ref?.instance as TestExplorer).manager;
  return {
    windows,
    fixture,
    manager,
    actions: TestBed.inject(ActionService),
    globalContext: TestBed.inject(GlobalContext),
    clipboard: TestBed.inject(NodeClipboard),
  };
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

/** Settles until `find` returns an element (lazy views load over several turns). */
async function until(fixture: ComponentFixture<unknown>, find: () => Element | null) {
  for (let i = 0; i < 20 && !find(); i++) await settle(fixture);
  const found = find();
  if (!found) throw new Error('Never rendered.');
  return found as HTMLElement;
}

afterEach(() => {
  document.body.querySelectorAll('mp-workspace').forEach((el) => {
    el.remove();
  });
});

describe('ExplorerManager', () => {
  it('holds the root, the explored context and the selection', async () => {
    const { manager } = await setup();
    const [a, b] = [new Item('a'), new Item('b')];
    const root = new Item('root', [a, b]);
    manager.setRootContext(root);
    expect(manager.rootContext()).toBe(root);
    expect(manager.exploredContext()).toBe(root);
    expect(manager.setSelectedNodes([a, a, b])).toBe(true);
    expect(manager.selectedNodes()).toEqual([a, b]);
    expect(manager.setSelectedNodes([a, b])).toBe(true);
    manager.setExploredContext(a, [b]);
    expect(manager.exploredContext()).toBe(a);
    expect(manager.selectedNodes()).toEqual([b]);
    manager.setRootContext(null);
    expect(manager.selectedNodes()).toEqual([]);
    await b.destroy();
    manager.setSelectedNodes([a, b]);
    expect(manager.selectedNodes()).toEqual([a]);
  });

  it('lets vetoes refuse a selection', async () => {
    const { manager } = await setup();
    const [a, b] = [new Item('a'), new Item('b')];
    const seen: { next?: readonly Node[]; current?: readonly Node[] } = {};
    const remove = manager.addSelectionVeto((next, current) => {
      seen.next = next;
      seen.current = current;
      return !next.includes(b);
    });
    expect(manager.setSelectedNodes([a])).toBe(true);
    expect(manager.setSelectedNodes([b])).toBe(false);
    expect(manager.selectedNodes()).toEqual([a]);
    expect(seen.current).toEqual([a]);
    remove();
    expect(manager.setSelectedNodes([b])).toBe(true);
  });

  it('makes the selection the view activated nodes and global context', async () => {
    const { manager, globalContext } = await setup();
    const a = new Item('Acme');
    manager.setSelectedNodes([a]);
    expect(globalContext.lookup.lookup(Node)).toBe(a);
    expect(globalContext.lookup.lookup(Customer)?.name).toBe('Acme');
  });

  it('exposes the selection through explorerLookup', async () => {
    const { manager } = await setup();
    const content = new InstanceContent();
    const acme = new Customer('Acme');
    content.add(acme, CustomerToken);
    const node = new Node({ displayName: 'n', lookup: new AbstractLookup(content) });
    const lookup = explorerLookup(manager);
    expect(lookup.lookupAll(Node)).toEqual([]);
    manager.setSelectedNodes([node]);
    expect(lookup.lookup(Node)).toBe(node);
    expect(lookup.lookup(CustomerToken)).toBe(acme);
    expect(lookup.lookup(Customer)).toBe(acme);
  });
});

describe('explorer callback actions', () => {
  it('deletes the selected nodes after asking', async () => {
    const { manager, actions, fixture } = await setup();
    const [a, b, c] = [new Item('a'), new Item('b', [], false), new Item('c')];
    manager.setRootContext(new Item('root', [a, b, c]));
    expect(actions.state(actionDef(actions, 'meridian.delete')).enabled()).toBe(false);
    manager.setSelectedNodes([a, b]);
    expect(actions.state(actionDef(actions, 'meridian.delete')).enabled()).toBe(false);
    manager.setSelectedNodes([a]);

    const answer = async (label: string) => {
      const dialog = await until(fixture, () => document.querySelector('[role="alertdialog"]'));
      const text = dialog.textContent;
      const button = [...dialog.querySelectorAll('button')].find(
        (b) => b.textContent.trim() === label,
      );
      button?.click();
      return text;
    };
    let deleting = actions.perform('meridian.delete');
    expect(await answer('No')).toContain('Are you sure you want to delete "a"?');
    expect(await deleting).toBe(true);
    expect(a.isDestroyed()).toBe(false);
    await settle(fixture);

    manager.setSelectedNodes([a, c]);
    deleting = actions.perform('meridian.delete');
    expect(await answer('Yes')).toContain('Confirm Object Deletion');
    await deleting;
    expect(a.isDestroyed()).toBe(true);
    expect(c.isDestroyed()).toBe(true);
    expect(manager.selectedNodes()).toEqual([]);
    await settle(fixture);

    const d = new Item('d');
    manager.setRootContext(new Item('root', [d]));
    manager.confirmDelete.set(false);
    manager.setSelectedNodes([d]);
    await actions.perform('meridian.delete');
    expect(d.isDestroyed()).toBe(true);
    expect(await manager.confirmDeletion([])).toBe(true);
  });

  it('copies, cuts and pastes through the node clipboard', async () => {
    const { manager, actions, clipboard } = await setup();
    const a = new Item('a');
    const target = new Item('target');
    const root = new Item('root', [a, target]);
    manager.setRootContext(root);
    manager.setSelectedNodes([a]);
    expect(actions.state(actionDef(actions, 'meridian.paste')).enabled()).toBe(false);
    await actions.perform('meridian.copy');
    expect(clipboard.contents()).toEqual({ nodes: [a], operation: 'copy' });
    manager.setSelectedNodes([target]);
    await actions.perform('meridian.paste');
    expect(target.received[0]?.operation).toBe('copy');
    expect(clipboard.contents()).not.toBeNull();

    manager.setSelectedNodes([a]);
    await actions.perform('meridian.cut');
    manager.setSelectedNodes([]);
    await actions.perform('meridian.paste');
    expect(root.received[0]?.operation).toBe('move');
    expect(clipboard.contents()).toBeNull();
  });

  it('reports a failed paste', async () => {
    const { manager, actions, clipboard } = await setup();
    const broken = new Item('broken');
    manager.setRootContext(new Item('root', [broken]));
    clipboard.copy([new Item('x')]);
    manager.setSelectedNodes([broken]);
    await actions.perform('meridian.paste');
    expect(TestBed.inject(StatusDisplayer).text()).toBe('Paste failed. Full');
  });

  it('refreshes the children of the target', async () => {
    const { manager, actions } = await setup();
    const root = new Item('root', [new Item('a')]);
    const spy = vi.spyOn(root.children, 'refresh');
    manager.setRootContext(root);
    expect(await actions.perform('meridian.refresh')).toBe(true);
    expect(spy).toHaveBeenCalled();
    manager.setSelectedNodes([new Item('leaf')]);
    expect(await actions.perform('meridian.refresh')).toBe(false);
  });

  it('renames and selects all through the focused explorer view', async () => {
    const { manager, actions } = await setup();
    const a = new Item('a');
    manager.setRootContext(new Item('root', [a]));
    manager.setSelectedNodes([a]);
    expect(await actions.perform('meridian.rename')).toBe(false);
    const handle = { rename: vi.fn(), selectAll: vi.fn() };
    const detach = manager.attachView(handle);
    expect(manager.activeView()).toBe(handle);
    expect(await actions.perform('meridian.rename')).toBe(true);
    expect(handle.rename).toHaveBeenCalledWith(a);
    expect(await actions.perform('meridian.selectAll')).toBe(true);
    expect(handle.selectAll).toHaveBeenCalled();
    detach();
    expect(manager.activeView()).toBeNull();
  });
});

describe('the Properties view', () => {
  it('follows the selection of the active view and keeps it while active', async () => {
    const { windows, fixture, manager } = await setup();
    const a = new Item('Acme');
    manager.setRootContext(new Item('root', [a]));
    manager.setSelectedNodes([a]);
    await windows.open('meridian.properties', { activate: false });
    const host = fixture.nativeElement as HTMLElement;
    const sheet = () => el(host, 'mp-properties-view');
    await until(fixture, () => host.querySelector('mp-property-sheet p'));
    expect(sheet().textContent).toContain('No properties.');
    expect(windows.contextOf('meridian.properties')?.tooltip()).toBe('Acme – Properties');
    windows.activate('meridian.properties');
    await settle(fixture);
    expect(sheet().textContent).toContain('No properties.');
    await windows.open('test.other');
    await settle(fixture);
    expect(sheet().textContent).toContain('No selection.');
  });
});

describe('the Navigator view', () => {
  it('shows the panel for the context type of the selection', async () => {
    const { windows, fixture, manager } = await setup();
    await windows.open('meridian.navigator', { activate: false });
    const host = fixture.nativeElement as HTMLElement;
    const navigator = () => el(host, 'mp-navigator-view');
    await until(fixture, () => host.querySelector('mp-navigator-view'));
    expect(navigator().textContent).toContain('No navigator for the selection.');

    const content = new InstanceContent();
    content.add(new Customer('Acme'), CustomerToken);
    manager.setSelectedNodes([new Node({ lookup: new AbstractLookup(content) })]);
    expect((await until(fixture, () => navigator().querySelector('.panel'))).textContent).toBe(
      'Acme',
    );

    const select = el(navigator(), 'select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Customers', 'Other']);
    select.value = 'other';
    select.dispatchEvent(new Event('change'));
    await until(fixture, () => navigator().querySelector('.panel-b'));

    windows.activate('meridian.navigator');
    await settle(fixture);
    expect(navigator().querySelector('.panel-b')).not.toBeNull();
  });
});

function actionDef(actions: ActionService, id: string) {
  const found = actions.find(id);
  if (!found) throw new Error(`No action ${id}`);
  return found.action;
}
