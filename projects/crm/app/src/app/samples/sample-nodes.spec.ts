import { AccountFolder, AccountNode, sampleData } from './sample-nodes';

const names = (folder: AccountFolder) => folder.children.nodes().map((n) => n.displayName());

describe('sample data', () => {
  it('moves accounts between folders and within one', () => {
    const { accounts, archive, root } = sampleData();
    expect(sampleData().root).toBe(root);
    const [acme, globex] = accounts.children.nodes();
    if (!acme || !globex) throw new Error('missing accounts');
    expect(archive.canDrop({ nodes: [acme], operation: 'move' })).toBe(true);
    expect(archive.canDrop({ nodes: [root], operation: 'move' })).toBe(false);
    archive.drop({ nodes: [acme], operation: 'move' });
    expect(names(archive)).toEqual(['Acme Corporation']);
    expect(acme.parent).toBe(archive);
    accounts.drop({ nodes: [globex], operation: 'move' }, 3);
    expect(names(accounts)).toEqual(['Initech', 'Umbrella Retail', 'Globex', 'Hooli']);
  });

  it('copies accounts with a new id', () => {
    const folder = new AccountFolder('Test', []);
    const node = new AccountNode({
      id: 'A-1',
      name: 'Solo',
      industry: 'retail',
      revenue: 1,
      active: false,
      since: null,
      color: '#000000',
    });
    folder.drop({ nodes: [node], operation: 'copy' });
    const [copy] = folder.children.nodes();
    expect(copy).toBeInstanceOf(AccountNode);
    expect((copy as AccountNode).bean()).toMatchObject({ name: 'Copy of Solo', id: 'C-1' });
    expect(copy?.icon()).toBe('file');
    expect(node.canDestroy() && node.canCopy() && node.canCut()).toBe(true);
  });
});
