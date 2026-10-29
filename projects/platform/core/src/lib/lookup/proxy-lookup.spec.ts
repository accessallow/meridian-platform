import { computed } from '@angular/core';
import { AbstractLookup, InstanceContent } from './instance-content';
import { capability } from './lookup';
import { ProxyLookup } from './proxy-lookup';

class Item {
  constructor(readonly name: string) {}
}
const Named = capability<{ name: string }>('test.Named');

function contentLookup(...items: Item[]) {
  const content = new InstanceContent();
  for (const item of items) content.add(item, Named);
  return { content, lookup: new AbstractLookup(content) };
}

describe('ProxyLookup', () => {
  it('merges its delegates in order', () => {
    const a = new Item('a');
    const b = new Item('b');
    const c = new Item('c');
    const proxy = new ProxyLookup(contentLookup(a, b).lookup, contentLookup(c).lookup);

    expect(proxy.lookupAll(Item)).toEqual([a, b, c]);
    expect(proxy.lookupAll(Named)).toEqual([a, b, c]);
    expect(proxy.lookup(Item)).toBe(a);
  });

  it('returns an object found in several delegates once, at its first position', () => {
    const shared = new Item('shared');
    const other = new Item('other');
    const proxy = new ProxyLookup(
      contentLookup(other, shared).lookup,
      contentLookup(shared).lookup,
    );
    expect(proxy.lookupAll(Item)).toEqual([other, shared]);
  });

  it('is empty without delegates', () => {
    expect(new ProxyLookup().lookupAll(Item)).toEqual([]);
  });

  it('follows changes inside its delegates', () => {
    const first = contentLookup();
    const proxy = new ProxyLookup(first.lookup);
    const items = proxy.result(Item);
    expect(items.instances()).toEqual([]);

    const a = new Item('a');
    first.content.add(a);
    expect(items.instances()).toEqual([a]);
  });

  it('switches delegates at runtime, and live results follow', () => {
    const a = new Item('a');
    const b = new Item('b');
    const left = contentLookup(a);
    const right = contentLookup(b);
    const proxy = new ProxyLookup(left.lookup);
    const items = proxy.result(Item);
    const names = computed(() =>
      items
        .instances()
        .map((i) => i.name)
        .join(),
    );

    expect(names()).toBe('a');
    proxy.setLookups(right.lookup);
    expect(names()).toBe('b');
    expect(proxy.lookups()).toEqual([right.lookup]);

    // The old delegate no longer matters.
    left.content.add(new Item('ignored'));
    expect(names()).toBe('b');

    proxy.setLookups(left.lookup, right.lookup);
    expect(names()).toBe('a,ignored,b');
    proxy.setLookups();
    expect(names()).toBe('');
  });

  it('keeps the same result array when switching to a lookup with the same matches', () => {
    const a = new Item('a');
    const left = contentLookup(a);
    const right = contentLookup(a);
    const proxy = new ProxyLookup(left.lookup);
    const before = proxy.result(Item).instances();
    proxy.setLookups(right.lookup);
    expect(proxy.result(Item).instances()).toBe(before);
  });

  it('nests', () => {
    const a = new Item('a');
    const inner = new ProxyLookup(contentLookup(a).lookup);
    const outer = new ProxyLookup(inner);
    const items = outer.result(Item);
    expect(items.first()).toBe(a);

    const b = new Item('b');
    inner.setLookups(contentLookup(b).lookup);
    expect(items.first()).toBe(b);
  });
});
