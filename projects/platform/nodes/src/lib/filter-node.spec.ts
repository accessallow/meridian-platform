import { Lookups } from '@meridian/core';
import { FilterNode } from './filter-node';
import { Children, Node, NodeTransfer } from './node';

class Folder extends Node {
  dropped: { transfer: NodeTransfer; index: number | undefined }[] = [];
  override canRename = () => true;
  override canDestroy = () => true;
  override canCopy = () => true;
  override canCut = () => false;
  override canDrop = () => true;
  override drop(transfer: NodeTransfer, index?: number) {
    this.dropped.push({ transfer, index });
  }
}

const leaf = (name: string) => new Node({ displayName: name });

describe('FilterNode', () => {
  function setup() {
    const children = Children.array(leaf('apple'), leaf('banana'), leaf('avocado'));
    const original = new Folder({
      displayName: 'Fruit',
      icon: 'folder',
      children,
      actions: ['open'],
      preferredAction: 'open',
      propertySets: [{ id: 'p', displayName: 'P', properties: [] }],
      lookup: Lookups.fixed(new Date(0)),
    });
    return { original, children };
  }

  it('shares the original presentation and delegates behaviour', async () => {
    const { original } = setup();
    const filter = new FilterNode(original);
    expect(filter.displayName).toBe(original.displayName);
    expect(filter.icon()).toBe('folder');
    expect(filter.lookup).toBe(original.lookup);
    expect(filter.actions(true)).toEqual(['open']);
    expect(filter.preferredAction()).toBe('open');
    expect(filter.propertySets()[0]?.id).toBe('p');
    expect(filter.canRename()).toBe(true);
    expect(filter.canDestroy()).toBe(true);
    expect(filter.canCopy()).toBe(true);
    expect(filter.canCut()).toBe(false);
    expect(filter.clipboardData()).toEqual({ 'text/plain': 'Fruit' });
    await filter.setName('Fruits');
    expect(original.displayName()).toBe('Fruits');
    await filter.destroy();
    expect(original.isDestroyed()).toBe(true);
    expect(filter.isDestroyed()).toBe(true);
  });

  it('filters and wraps children at every level, keeping wrappers stable', async () => {
    const { original, children } = setup();
    const filter = new FilterNode(original, { filter: (n) => n.displayName().startsWith('a') });
    const shown = await filter.children.ensureLoaded();
    expect(shown.map((n) => n.displayName())).toEqual(['apple', 'avocado']);
    expect(shown[0]).toBeInstanceOf(FilterNode);
    expect(shown[0]?.parent).toBe(filter);
    children.add([leaf('apricot')]);
    expect(filter.children.nodes()[0]).toBe(shown[0]);
    expect(filter.children.nodes()).toHaveLength(3);
    expect(filter.children.async).toBe(false);
    expect(filter.children.loading()).toBe(false);
    expect(filter.children.loaded()).toBe(true);
    expect(filter.children.error()).toBeNull();
    filter.children.load();
    filter.children.refresh();
    const leafFilter = new FilterNode(leaf('x'));
    expect(leafFilter.children.isLeaf).toBe(true);
  });

  it('drops originals at the matching original index', () => {
    const { original } = setup();
    const filter = new FilterNode(original, { filter: (n) => n.displayName() !== 'banana' });
    const avocado = filter.children.nodes()[1];
    if (!avocado) throw new Error('missing');
    const transfer: NodeTransfer = { nodes: [avocado], operation: 'move' };
    expect(filter.canDrop(transfer, 1)).toBe(true);
    void filter.drop(transfer, 1);
    void filter.drop(transfer, 5);
    void filter.drop(transfer);
    expect(original.dropped.map((d) => d.index)).toEqual([2, 3, undefined]);
    expect(original.dropped[0]?.transfer.nodes[0]).toBe((avocado as FilterNode).original);
  });

  it('accepts its own children, lookup and wrapper', () => {
    const { original } = setup();
    const lookup = Lookups.empty();
    const custom = new FilterNode(original, { lookup, children: Children.LEAF });
    expect(custom.lookup).toBe(lookup);
    expect(custom.children.isLeaf).toBe(true);
    const plain = new FilterNode(original, { wrap: (n) => n });
    expect(plain.children.nodes()[0]?.displayName()).toBe('apple');
    expect(plain.children.nodes()[0]).not.toBeInstanceOf(FilterNode);
  });

  it('refreshes the original', async () => {
    const reloads: string[] = [];
    const original = new Node({
      refresh: () => {
        reloads.push('reload');
      },
    });
    await new FilterNode(original).refresh();
    expect(reloads).toEqual(['reload']);
  });
});
