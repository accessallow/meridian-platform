import { computed, effect, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AbstractLookup, InstanceContent } from './instance-content';
import {
  capability,
  isCapabilityToken,
  isLookupProvider,
  LookupBase,
  LookupKey,
  lookupKeyName,
  sameItems,
} from './lookup';

class Animal {
  constructor(readonly name: string) {}
}
class Dog extends Animal {}
class Cat extends Animal {}
class Car {
  readonly wheels = 4;
}

interface Openable {
  open(): string;
}
const Openable = capability<Openable>('test.Openable');
interface Savable {
  save(): void;
}
const Savable = capability<Savable>('test.Savable');

function setup() {
  const content = new InstanceContent();
  return { content, lookup: new AbstractLookup(content) };
}

describe('capability', () => {
  it('interns tokens by name', () => {
    expect(capability('test.Openable')).toBe(Openable);
    expect(capability('test.Other')).not.toBe(Openable);
  });

  it('creates frozen, recognisable tokens', () => {
    expect(Object.isFrozen(Openable)).toBe(true);
    expect(isCapabilityToken(Openable)).toBe(true);
    expect(isCapabilityToken(Dog)).toBe(false);
  });

  it('names keys for diagnostics', () => {
    expect(lookupKeyName(Openable)).toBe('test.Openable');
    expect(lookupKeyName(Dog)).toBe('Dog');
    expect(
      lookupKeyName(
        (() =>
          class {
            readonly anonymous = true;
          })() as LookupKey<unknown>,
      ),
    ).toBe('(anonymous class)');
  });
});

describe('AbstractLookup over InstanceContent', () => {
  it('finds instances by class, including subclasses, like instanceof', () => {
    const { content, lookup } = setup();
    const rex = new Dog('Rex');
    const tom = new Cat('Tom');
    content.add(rex);
    content.add(tom);
    content.add(new Car());

    expect(lookup.lookupAll(Animal)).toEqual([rex, tom]);
    expect(lookup.lookupAll(Dog)).toEqual([rex]);
    expect(lookup.lookup(Cat)).toBe(tom);
    expect(lookup.lookupAll(Object)).toHaveLength(3);
  });

  it('returns null and an empty list when nothing matches', () => {
    const { lookup } = setup();
    expect(lookup.lookup(Dog)).toBeNull();
    expect(lookup.lookupAll(Dog)).toEqual([]);
  });

  it('finds objects by capability token only when registered with it', () => {
    const { content, lookup } = setup();
    const document = { open: () => 'opened', save: () => undefined };
    const plain = { open: () => 'not registered' };
    content.add(document, Openable, Savable);
    content.add(plain);

    expect(lookup.lookupAll(Openable)).toEqual([document]);
    expect(lookup.lookup(Savable)).toBe(document);
    expect(lookup.lookup(Openable)?.open()).toBe('opened');
  });

  it('keeps insertion order and does not duplicate a re-added object', () => {
    const { content, lookup } = setup();
    const a = new Dog('a');
    const b = new Dog('b');
    content.add(a);
    content.add(b);
    content.add(a);

    expect(lookup.lookupAll(Dog)).toEqual([a, b]);
  });

  it('adds capabilities to an object that is already present, keeping its position', () => {
    const { content, lookup } = setup();
    const doc = { open: () => '', save: () => undefined };
    const other = new Dog('other');
    content.add(doc, Openable);
    content.add(other);
    content.add(doc, Savable);

    expect(lookup.lookup(Savable)).toBe(doc);
    expect(lookup.lookup(Openable)).toBe(doc);
    expect(content.entries().map((e) => e.instance)).toEqual([doc, other]);
  });

  it('does not change its entries when re-adding known capabilities', () => {
    const { content } = setup();
    const doc = { open: () => '' };
    content.add(doc, Openable);
    const before = content.entries();
    content.add(doc, Openable);
    expect(content.entries()).toBe(before);
  });

  it('supports removing, replacing and clearing', () => {
    const { content, lookup } = setup();
    const a = new Dog('a');
    const b = new Dog('b');
    content.add(a);
    content.add(b);

    content.remove(a);
    expect(lookup.lookupAll(Dog)).toEqual([b]);

    const before = content.entries();
    content.remove(a);
    expect(content.entries()).toBe(before);

    const c = new Cat('c');
    content.set([c, c, b]);
    expect(lookup.lookupAll(Animal)).toEqual([c, b]);

    content.clear();
    expect(lookup.lookupAll(Animal)).toEqual([]);
  });

  it('forgets capability registrations when objects are replaced with set()', () => {
    const { content, lookup } = setup();
    const doc = { open: () => '' };
    content.add(doc, Openable);
    content.set([doc]);
    expect(lookup.lookup(Openable)).toBeNull();
  });

  it('creates its own content when none is given', () => {
    expect(new AbstractLookup().lookupAll(Object)).toEqual([]);
  });
});

describe('LookupResult', () => {
  it('is cached per key', () => {
    const { lookup } = setup();
    expect(lookup.result(Dog)).toBe(lookup.result(Dog));
    expect(lookup.result(Dog)).not.toBe(lookup.result(Cat));
  });

  it('follows dynamic additions and removals', () => {
    const { content, lookup } = setup();
    const dogs = lookup.result(Dog);
    expect(dogs.instances()).toEqual([]);
    expect(dogs.first()).toBeNull();

    const rex = new Dog('Rex');
    content.add(rex);
    expect(dogs.instances()).toEqual([rex]);
    expect(dogs.first()).toBe(rex);

    content.remove(rex);
    expect(dogs.instances()).toEqual([]);
    expect(dogs.first()).toBeNull();
  });

  it('is fine-grained: unrelated changes keep the same array', () => {
    const { content, lookup } = setup();
    const rex = new Dog('Rex');
    content.add(rex);
    const dogs = lookup.result(Dog);
    const before = dogs.instances();

    content.add(new Cat('Tom'));
    content.add(new Car());

    expect(dogs.instances()).toBe(before);
  });

  it('notifies reactive consumers only when matches change', () => {
    const { content, lookup } = setup();
    const dogs = lookup.result(Dog);
    let evaluations = 0;
    const names = computed(() => {
      evaluations++;
      return dogs.instances().map((d) => d.name);
    });

    expect(names()).toEqual([]);
    content.add(new Cat('Tom'));
    expect(names()).toEqual([]);
    expect(evaluations).toBe(1);

    content.add(new Dog('Rex'));
    expect(names()).toEqual(['Rex']);
    expect(evaluations).toBe(2);
  });

  it('notifies when the order of matches changes', () => {
    const { content, lookup } = setup();
    const a = new Dog('a');
    const b = new Dog('b');
    content.add(a);
    content.add(b);
    const dogs = lookup.result(Dog);
    expect(dogs.instances()).toEqual([a, b]);

    content.set([b, a]);
    expect(dogs.instances()).toEqual([b, a]);
  });

  it('drives effects', () => {
    const { content, lookup } = setup();
    const seen: string[][] = [];
    runInInjectionContext(TestBed.inject(Injector), () => {
      effect(() => {
        seen.push(
          lookup
            .result(Dog)
            .instances()
            .map((d) => d.name),
        );
      });
    });
    TestBed.tick();
    content.add(new Dog('Rex'));
    TestBed.tick();
    content.add(new Car());
    TestBed.tick();

    expect(seen).toEqual([[], ['Rex']]);
  });

  it('makes plain lookup calls reactive inside computed', () => {
    const { content, lookup } = setup();
    const hasDog = computed(() => lookup.lookup(Dog) !== null);
    expect(hasDog()).toBe(false);
    content.add(new Dog('Rex'));
    expect(hasDog()).toBe(true);
  });
});

describe('LookupBase', () => {
  it('gives custom lookups lookup() and result() from lookupAll()', () => {
    class Numbers extends LookupBase {
      lookupAll<T>(key: LookupKey<T>): readonly T[] {
        return [new Dog('one'), new Cat('two')].filter(
          (x) => !isCapabilityToken(key) && x instanceof key,
        ) as T[];
      }
    }
    const lookup = new Numbers();
    expect(lookup.lookup(Cat)?.name).toBe('two');
    expect(lookup.result(Animal).instances()).toHaveLength(2);
    expect(lookup.result(Car).first()).toBeNull();
  });
});

describe('sameItems', () => {
  it('compares arrays by identity of their items', () => {
    const a = {};
    expect(sameItems([a], [a])).toBe(true);
    expect(sameItems([a], [{}])).toBe(false);
    expect(sameItems([a], [a, a])).toBe(false);
  });
});

describe('isLookupProvider', () => {
  it('recognises objects with a lookup', () => {
    expect(isLookupProvider({ lookup: new AbstractLookup() })).toBe(true);
    expect(isLookupProvider({ lookup: {} })).toBe(false);
    expect(isLookupProvider({ lookup: null })).toBe(false);
    expect(isLookupProvider({})).toBe(false);
    expect(isLookupProvider(null)).toBe(false);
    expect(isLookupProvider('lookup')).toBe(false);
  });
});
