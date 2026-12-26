import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { defineModule } from '../module/module-descriptor';
import { ContributionRegistry } from '../registry/contribution-registry';
import { AbstractLookup, InstanceContent } from './instance-content';
import { capability } from './lookup';
import { Lookups } from './lookups';

class Shape {
  readonly sides: number = 0;
}
class Circle extends Shape {}
class Square extends Shape {}

interface Provider {
  readonly name: string;
}
const Provider = capability<Provider>('test.Provider');

describe('Lookups.fixed, singleton and empty', () => {
  it('holds a fixed set of objects, matched by class', () => {
    const circle = new Circle();
    const square = new Square();
    const lookup = Lookups.fixed(circle, square, circle);

    expect(lookup.lookupAll(Shape)).toEqual([circle, square]);
    expect(lookup.lookup(Square)).toBe(square);
    expect(lookup.result(Circle).instances()).toEqual([circle]);
    expect(lookup.lookup(Provider)).toBeNull();
  });

  it('holds exactly one object', () => {
    const circle = new Circle();
    expect(Lookups.singleton(circle).lookupAll(Shape)).toEqual([circle]);
  });

  it('is empty, and shared', () => {
    expect(Lookups.empty().lookupAll(Object)).toEqual([]);
    expect(Lookups.empty()).toBe(Lookups.empty());
  });
});

describe('Lookups.exclude', () => {
  it('hides objects matching a class key', () => {
    const circle = new Circle();
    const square = new Square();
    const lookup = Lookups.exclude(Lookups.fixed(circle, square), Circle);

    expect(lookup.lookupAll(Shape)).toEqual([square]);
    expect(lookup.lookupAll(Circle)).toEqual([]);
  });

  it('hides objects registered under a capability token', () => {
    const content = new InstanceContent();
    const registered = { name: 'registered' };
    const plain = new Circle();
    content.add(registered, Provider);
    content.add(plain);
    const lookup = Lookups.exclude(new AbstractLookup(content), Provider);

    expect(lookup.lookupAll(Object)).toEqual([plain]);
    expect(lookup.lookup(Provider)).toBeNull();
  });

  it('stays live', () => {
    const content = new InstanceContent();
    const lookup = Lookups.exclude(new AbstractLookup(content), Square);
    const shapes = lookup.result(Shape);
    const circle = new Circle();
    content.add(circle);
    content.add(new Square());
    expect(shapes.instances()).toEqual([circle]);
  });
});

describe('Lookups.forPath', () => {
  const provider = (name: string) => ({ name });

  it('creates instances lazily, only when queried', async () => {
    const factory = vi.fn(() => new Circle());
    const { registry } = await createTestPlatform({
      modules: [
        defineModule({
          id: 'test.shapes',
          displayName: 'Shapes',
          version: '1.0.0',
          layer: { Shapes: [{ id: 'circle', instance: factory }] },
        }),
      ],
    });

    const lookup = Lookups.forPath('Shapes', registry);
    expect(factory).not.toHaveBeenCalled();
    expect(lookup.lookupAll(Shape)).toHaveLength(1);
    expect(lookup.lookupAll(Circle)).toHaveLength(1);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('adds asynchronously loaded instances when they arrive', async () => {
    const circle = new Circle();
    const { registry } = await createTestPlatform({
      modules: [
        defineModule({
          id: 'test.shapes',
          displayName: 'Shapes',
          version: '1.0.0',
          layer: { Shapes: [{ id: 'circle', instance: () => Promise.resolve(circle) }] },
        }),
      ],
    });
    const shapes = Lookups.forPath('Shapes', registry).result(Shape);

    expect(shapes.instances()).toEqual([]);
    await vi.waitFor(() => {
      expect(shapes.instances()).toEqual([circle]);
    });
  });

  it('matches tokens through the instanceOf attribute without loading other entries', async () => {
    const other = vi.fn(() => new Circle());
    const { registry } = await createTestPlatform({
      modules: [
        defineModule({
          id: 'test.providers',
          displayName: 'Providers',
          version: '1.0.0',
          layer: {
            QuickSearch: [
              {
                id: 'b',
                position: 20,
                attrs: { instanceOf: ['test.Provider', 'x'] },
                instance: () => provider('b'),
              },
              {
                id: 'a',
                position: 10,
                attrs: { instanceOf: 'test.Provider' },
                instance: () => provider('a'),
              },
              { id: 'other', position: 30, instance: other },
            ],
          },
        }),
      ],
    });

    const providers = Lookups.forPath('QuickSearch', registry).lookupAll(Provider);
    expect(providers.map((p) => p.name)).toEqual(['a', 'b']);
    expect(other).not.toHaveBeenCalled();
  });

  it('skips entries without an instance and entries whose loading fails', async () => {
    const { registry } = await createTestPlatform({
      modules: [
        defineModule({
          id: 'test.broken',
          displayName: 'Broken',
          version: '1.0.0',
          layer: {
            Shapes: [
              { id: 'data-only', attrs: { label: 'x' } },
              { id: 'broken', instance: () => Promise.reject(new Error('offline')) },
            ],
          },
        }),
      ],
    });
    const lookup = Lookups.forPath('Shapes', registry);
    expect(lookup.lookupAll(Shape)).toEqual([]);
    await Promise.resolve();
    await Promise.resolve();
    expect(lookup.lookupAll(Shape)).toEqual([]);
  });

  it('follows modules being enabled and disabled', async () => {
    const shapes = defineModule({
      id: 'test.shapes',
      displayName: 'Shapes',
      version: '1.0.0',
      enabledByDefault: false,
      layer: { Shapes: [{ id: 'square', instance: () => new Square() }] },
    });
    const { registry, modules } = await createTestPlatform({ modules: [shapes] });
    const result = Lookups.forPath('Shapes', registry).result(Shape);

    expect(result.instances()).toEqual([]);
    await modules.enable('test.shapes');
    expect(result.instances()).toHaveLength(1);
    await modules.disable('test.shapes');
    expect(result.instances()).toEqual([]);
  });

  it('uses the injected registry in an injection context', async () => {
    const test = await createTestPlatform();
    const registry = test.inject(ContributionRegistry);
    registry.addLayer('manual', { Shapes: [{ id: 'c', instance: () => new Circle() }] });
    const lookup = TestBed.runInInjectionContext(() => Lookups.forPath('Shapes'));
    expect(lookup.lookupAll(Circle)).toHaveLength(1);
  });
});

describe('Lookups.keyed', () => {
  interface Sizer {
    readonly size: number;
  }
  const Sizer = capability<Sizer>('test.Sizer');

  it('finds each object under its own capability only', () => {
    const provider = { name: 'p' };
    const sizer = { size: 3 };
    const lookup = Lookups.keyed([Provider, provider], [Sizer, sizer]);
    expect(lookup.lookup(Provider)).toBe(provider);
    expect(lookup.lookupAll(Sizer)).toEqual([sizer]);
  });

  it('finds objects by class too, once each', () => {
    const both = Object.assign(new Circle(), { name: 'c', size: 1 });
    const lookup = Lookups.keyed([Provider, both], [Sizer, both]);
    expect(lookup.lookupAll(Shape)).toEqual([both]);
    expect(lookup.lookup(Square)).toBeNull();
  });

  it('can be created inside a computed', () => {
    const lookup = computed(() => Lookups.keyed([Provider, { name: 'late' }]));
    expect(lookup().lookup(Provider)?.name).toBe('late');
  });
});
