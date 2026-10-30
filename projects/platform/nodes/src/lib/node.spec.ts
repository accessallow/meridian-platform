import { signal } from '@angular/core';
import { capability, Lookups } from '@meridian/core';
import { ChildFactory, Children, KeysResult, Node, NodeTransfer, Subscribable } from './node';
import { NodeClipboard } from './node-clipboard';

class Customer {
  constructor(readonly name: string) {}
}

const leaf = (name: string) => new Node({ displayName: name });

/** A factory whose keys the test controls. */
class Keys<K> extends ChildFactory<K> {
  created: K[] = [];
  signals: AbortSignal[] = [];
  constructor(
    public keys: () => KeysResult<K>,
    private readonly make: (key: K) => Node | readonly Node[] | null = (key) => leaf(String(key)),
  ) {
    super();
  }
  createKeys(abort: AbortSignal): KeysResult<K> {
    this.signals.push(abort);
    return this.keys();
  }
  createNode(key: K): Node | readonly Node[] | null {
    this.created.push(key);
    return this.make(key);
  }
}

function deferred<T>() {
  const handle: { resolve?: (value: T) => void; reject?: (error: unknown) => void } = {};
  const promise = new Promise<T>((resolve, reject) => {
    handle.resolve = resolve;
    handle.reject = reject;
  });
  return {
    promise,
    resolve: (value: T) => handle.resolve?.(value),
    reject: (error: unknown) => handle.reject?.(error),
  };
}

const names = (nodes: readonly Node[]) => nodes.map((n) => n.displayName());

describe('Node', () => {
  it('has defaults for everything', async () => {
    const node = new Node();
    expect(node.displayName()).toBe('');
    expect(node.name()).toBe('');
    expect(node.htmlDisplayName()).toBeNull();
    expect(node.icon()).toBeNull();
    expect(node.shortDescription()).toBe('');
    expect(node.lookup.lookupAll(Object)).toEqual([]);
    expect(node.children).toBe(Children.LEAF);
    expect(node.parent).toBeNull();
    expect(node.actions(true)).toEqual([]);
    expect(node.preferredAction()).toBeNull();
    expect(node.propertySets()).toEqual([]);
    expect(node.canRename()).toBe(false);
    expect(node.canDestroy()).toBe(false);
    expect(node.canCopy()).toBe(false);
    expect(node.canCut()).toBe(false);
    const transfer: NodeTransfer = { nodes: [], operation: 'copy' };
    expect(node.canDrop(transfer)).toBe(false);
    await node.drop(transfer, 0);
    expect(node.isDestroyed()).toBe(false);
  });

  it('takes its presentation, lookup and actions from options', () => {
    const customer = new Customer('Acme');
    const icon = signal<string | null>('users');
    const node = new Node({
      displayName: 'Acme Corp',
      name: 'acme',
      htmlDisplayName: '<b>Acme</b> Corp',
      icon,
      shortDescription: 'A customer',
      lookup: Lookups.fixed(customer),
      actions: ['a.open', null, { folder: 'Actions/More' }],
      preferredAction: 'a.open',
      propertySets: [{ id: 'p', displayName: 'P', properties: [] }],
    });
    expect(node.name()).toBe('acme');
    expect(node.htmlDisplayName()).toBe('<b>Acme</b> Corp');
    expect(node.icon).toBe(icon);
    expect(node.shortDescription()).toBe('A customer');
    expect(node.lookup.lookup(Customer)).toBe(customer);
    expect(node.actions(false)).toHaveLength(3);
    expect(node.preferredAction()).toBe('a.open');
    expect(node.propertySets()[0]?.id).toBe('p');
    expect(node.clipboardData()).toEqual({ 'text/plain': 'Acme Corp' });
  });

  it('names itself after its display name and renames both', async () => {
    const node = leaf('Draft');
    expect(node.name()).toBe('Draft');
    await node.setName('Final');
    expect(node.name()).toBe('Final');
    expect(node.displayName()).toBe('Final');
  });

  it('refuses children that already belong to another node', () => {
    const children = Children.array();
    new Node({ children });
    expect(() => new Node({ displayName: 'other', children })).toThrow(/already belong/);
    expect(() => new Node({ children: Children.LEAF })).not.toThrow();
  });
});

describe('Children.array', () => {
  it('adds, inserts, removes and replaces children, tracking their parent', async () => {
    const a = leaf('a');
    const children = Children.array(a);
    const parent = new Node({ displayName: 'parent', children });
    expect(a.parent).toBe(parent);
    const [b, c, d] = [leaf('b'), leaf('c'), leaf('d')];
    children.add([b]);
    children.add([c], 0);
    children.add([d], 99);
    expect(names(children.nodes())).toEqual(['c', 'a', 'b', 'd']);
    expect(c.parent).toBe(parent);
    children.remove(a);
    expect(a.parent).toBeNull();
    children.set([b, d]);
    expect(c.parent).toBeNull();
    expect(names(await children.ensureLoaded())).toEqual(['b', 'd']);
    expect(children.findChild('d')).toBe(d);
    expect(children.findChild('zz')).toBeNull();
    expect(children.loading()).toBe(false);
    expect(children.loaded()).toBe(true);
    expect(children.error()).toBeNull();
    children.load();
    children.refresh();
  });

  it('drops destroyed nodes', async () => {
    const a = leaf('a');
    const children = Children.array(a, leaf('b'));
    new Node({ children });
    await a.destroy();
    expect(a.isDestroyed()).toBe(true);
    expect(names(children.nodes())).toEqual(['b']);
  });
});

describe('Children.create', () => {
  it('is empty until loaded, then creates a node per key', async () => {
    const factory = new Keys(() => ['a', 'b']);
    const children = Children.create(factory);
    const parent = new Node({ children });
    expect(children.isLeaf).toBe(false);
    expect(children.async).toBe(false);
    expect(children.nodes()).toEqual([]);
    expect(children.loaded()).toBe(false);
    const nodes = await children.ensureLoaded();
    expect(names(nodes)).toEqual(['a', 'b']);
    expect(nodes[0]?.parent).toBe(parent);
    expect(children.loaded()).toBe(true);
    children.load();
    expect(factory.signals).toHaveLength(1);
  });

  it('shows loading while keys are computed and reuses nodes across refreshes', async () => {
    let pending = deferred<readonly string[]>();
    const factory = new Keys(() => pending.promise);
    const children = Children.create(factory, { async: true });
    new Node({ children });
    expect(children.async).toBe(true);
    const loaded = children.ensureLoaded();
    expect(children.loading()).toBe(true);
    pending.resolve(['a', 'b']);
    const first = await loaded;
    expect(children.loading()).toBe(false);

    pending = deferred();
    factory.refresh();
    expect(children.loading()).toBe(true);
    pending.resolve(['b', 'c']);
    const second = await children.ensureLoaded();
    expect(names(second)).toEqual(['b', 'c']);
    expect(second[0]).toBe(first[1]);
    expect(first[0]?.parent).toBeNull();
    expect(factory.created).toEqual(['a', 'b', 'c']);
  });

  it('ignores the result of a superseded request and aborts it', async () => {
    const slow = deferred<readonly string[]>();
    const fast = deferred<readonly string[]>();
    const answers = [slow.promise, fast.promise];
    const factory = new Keys(() => answers.shift() ?? Promise.resolve([]));
    const children = Children.create(factory);
    new Node({ children });
    children.load();
    children.refresh();
    expect(factory.signals[0]?.aborted).toBe(true);
    fast.resolve(['fast']);
    slow.resolve(['slow']);
    await children.ensureLoaded();
    await Promise.resolve();
    expect(names(children.nodes())).toEqual(['fast']);
  });

  it('reports failures', async () => {
    const factory = new Keys<string>(() => Promise.reject(new Error('offline')));
    const children = Children.create(factory);
    new Node({ children });
    expect(await children.ensureLoaded()).toEqual([]);
    expect((children.error() as Error).message).toBe('offline');

    const throwing = Children.create(
      new Keys<string>(() => {
        throw new Error('broken');
      }),
    );
    expect(await throwing.ensureLoaded()).toEqual([]);
    expect((throwing.error() as Error).message).toBe('broken');
    expect(throwing.loading()).toBe(false);
  });

  it('follows a stream of keys', async () => {
    const observer: {
      next?: (keys: readonly string[]) => void;
      error?: (e: unknown) => void;
      complete?: () => void;
    } = {};
    let unsubscribed = 0;
    const stream: Subscribable<readonly string[]> = {
      subscribe: (o) => {
        Object.assign(observer, o);
        return {
          unsubscribe: () => {
            unsubscribed++;
          },
        };
      },
    };
    const children = Children.create(new Keys(() => stream));
    const loaded = children.ensureLoaded();
    observer.next?.(['a']);
    expect(names(await loaded)).toEqual(['a']);
    expect(children.loading()).toBe(true);
    observer.next?.(['a', 'b']);
    expect(names(children.nodes())).toEqual(['a', 'b']);
    observer.complete?.();
    expect(children.loading()).toBe(false);
    children.refresh();
    expect(unsubscribed).toBe(1);
    observer.error?.(new Error('lost'));
    expect((children.error() as Error).message).toBe('lost');
  });

  it('supports several nodes per key, none, and custom key identity', async () => {
    class Multi extends Keys<{ id: number }> {
      override keyId(key: { id: number }): unknown {
        return key.id;
      }
    }
    const factory = new Multi(
      () => [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 1 }],
      (key) =>
        key.id === 2 ? null : key.id === 3 ? [leaf('3a'), leaf('3b')] : leaf(String(key.id)),
    );
    const children = Children.create(factory);
    expect(names(await children.ensureLoaded())).toEqual(['1', '3a', '3b']);
    factory.refresh();
    await children.ensureLoaded();
    expect(factory.created).toHaveLength(3);
  });

  it('refreshes through the node: its children by default, or its own reload', async () => {
    let keys: readonly string[] = ['a'];
    const factory = new Keys(() => keys);
    const children = Children.create(factory);
    const node = new Node({ children });
    await children.ensureLoaded();
    keys = ['a', 'b'];
    await node.refresh();
    expect(names(await children.ensureLoaded())).toEqual(['a', 'b']);

    const reloads: string[] = [];
    const source = new Node({
      children: Children.create(new Keys(() => ['x'])),
      refresh: () => {
        reloads.push('reload');
        return Promise.resolve();
      },
    });
    await source.refresh();
    expect(reloads).toEqual(['reload']);
  });

  it('drops destroyed nodes until the next refresh', async () => {
    const children = Children.create(new Keys(() => ['a', 'b']));
    const [a] = await children.ensureLoaded();
    await a?.destroy();
    expect(names(children.nodes())).toEqual(['b']);
  });
});

describe('NodeClipboard', () => {
  it('holds copied and cut nodes', () => {
    const clipboard = new NodeClipboard();
    const node = leaf('a');
    clipboard.copy([node]);
    expect(clipboard.contents()).toEqual({ nodes: [node], operation: 'copy' });
    clipboard.cut([node]);
    expect(clipboard.contents()?.operation).toBe('move');
    clipboard.clear();
    expect(clipboard.contents()).toBeNull();
  });
});

describe('capability lookups on nodes', () => {
  it('works with tokens registered in the node lookup', () => {
    const Named = capability<{ name: string }>('test.Named');
    const node = new Node({ lookup: Lookups.fixed(new Customer('x')) });
    expect(node.lookup.lookup(Named)).toBeNull();
  });
});

describe('Node behaviour options', () => {
  it('computes actions and accepts drops through functions', async () => {
    const drops: (number | undefined)[] = [];
    const node = new Node({
      actions: (context) => (context ? ['menu'] : ['toolbar']),
      canDrop: (transfer) => transfer.operation === 'copy',
      drop: (_transfer, index) => {
        drops.push(index);
      },
    });
    expect(node.actions(true)).toEqual(['menu']);
    expect(node.actions(false)).toEqual(['toolbar']);
    expect(node.canDrop({ nodes: [], operation: 'copy' })).toBe(true);
    expect(node.canDrop({ nodes: [], operation: 'move' })).toBe(false);
    await node.drop({ nodes: [], operation: 'copy' }, 2);
    expect(drops).toEqual([2]);
  });
});
