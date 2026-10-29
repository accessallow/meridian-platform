import { inject, Injectable } from '@angular/core';
import { createTestPlatform } from '@meridian/testing';
import { capability } from '../lookup/lookup';
import { defineModule, ModuleDescriptor, service, ServiceRegistration } from './module-descriptor';
import { MODULE_CONTEXT } from './module-manager';

interface Formatter {
  readonly name: string;
}
const Formatter = capability<Formatter>('test.Formatter');

abstract class Store {
  abstract readonly kind: string;
}
class MemoryStore extends Store {
  readonly kind = 'memory';
}

function withServices(
  id: string,
  services: readonly ServiceRegistration[],
  extra: Partial<ModuleDescriptor> = {},
) {
  return defineModule({ id, displayName: id, version: '1.0.0', services, ...extra });
}

const names = (formatters: readonly Formatter[]) => formatters.map((f) => f.name);

describe('DefaultLookup', () => {
  it('orders services by position, unpositioned ones last in registration order', async () => {
    const { lookup } = await createTestPlatform({
      modules: [
        withServices('a', [
          { token: Formatter, useValue: { name: 'loose-a' } },
          { token: Formatter, useValue: { name: 'p200' }, position: 200 },
        ]),
        withServices('b', [
          { token: Formatter, useValue: { name: 'p100' }, position: 100 },
          { token: Formatter, useValue: { name: 'loose-b' } },
          { token: Formatter, useValue: { name: 'p100-later' }, position: 100 },
        ]),
      ],
    });
    expect(names(lookup.lookupAll(Formatter))).toEqual([
      'p100',
      'p100-later',
      'p200',
      'loose-a',
      'loose-b',
    ]);
  });

  it('hides superseded registrations and reports them', async () => {
    const { lookup } = await createTestPlatform({
      modules: [
        withServices('base', [
          { id: 'base.formatter', token: Formatter, useValue: { name: 'base' } },
        ]),
        withServices('better', [
          {
            id: 'better.formatter',
            token: Formatter,
            useValue: { name: 'better' },
            supersedes: ['base.formatter'],
          },
        ]),
      ],
    });
    expect(names(lookup.lookupAll(Formatter))).toEqual(['better']);
    expect(lookup.superseded()).toEqual(['base.formatter']);
  });

  it('creates services lazily, once, in the module injector', async () => {
    const created: string[] = [];
    @Injectable()
    class ContextAwareStore extends Store {
      readonly kind = inject(MODULE_CONTEXT).id;
      constructor() {
        super();
        created.push(this.kind);
      }
    }
    const { lookup } = await createTestPlatform({
      modules: [withServices('stores', [service({ token: Store, useClass: ContextAwareStore })])],
    });

    expect(created).toEqual([]);
    const store = lookup.lookup(Store);
    expect(store?.kind).toBe('stores');
    expect(lookup.lookup(Store)).toBe(store);
    expect(created).toEqual(['stores']);
  });

  it('runs factories in the module injection context with the module context', async () => {
    const { lookup } = await createTestPlatform({
      modules: [
        withServices('factories', [
          {
            token: Formatter,
            useFactory: (ctx) => ({ name: `${ctx.id}/${inject(MODULE_CONTEXT).id}` }),
          },
        ]),
      ],
    });
    expect(lookup.lookup(Formatter)?.name).toBe('factories/factories');
  });

  it('matches class tokens by the registered token and its superclasses, not by implementation class', async () => {
    const { lookup } = await createTestPlatform({
      modules: [withServices('stores', [{ token: MemoryStore, useClass: MemoryStore }])],
    });
    expect(lookup.lookup(Store)?.kind).toBe('memory');
    expect(lookup.lookup(MemoryStore)?.kind).toBe('memory');
    expect(lookup.lookup(Formatter)).toBeNull();
  });

  it('does not match a capability token against a class token, or the other way round', async () => {
    const StoreToken = capability<Store>('test.Store');
    const { lookup } = await createTestPlatform({
      modules: [withServices('a', [{ token: StoreToken, useValue: new MemoryStore() }])],
    });
    expect(lookup.lookup(StoreToken)?.kind).toBe('memory');
    expect(lookup.lookup(Store)).toBeNull();
  });

  it('allows falsy values with useValue', async () => {
    const Flag = capability<{ on: boolean } | null>('test.Flag');
    const { lookup } = await createTestPlatform({
      modules: [withServices('a', [{ token: Flag, useValue: null }])],
    });
    expect(lookup.lookupAll(Flag)).toEqual([null]);
  });

  it('skips and logs services that cannot be created', async () => {
    const test = await createTestPlatform({
      modules: [
        withServices('bad', [
          {
            id: 'bad.formatter',
            token: Formatter,
            useFactory: () => {
              throw new Error('no config');
            },
          },
          { token: Formatter },
          { token: Formatter, useValue: { name: 'ok' } },
        ]),
      ],
    });
    expect(names(test.lookup.lookupAll(Formatter))).toEqual(['ok']);
    expect(names(test.lookup.lookupAll(Formatter))).toEqual(['ok']);
    const errors = test.log
      .records()
      .filter((r) => r.level === 'error')
      .map((r) => r.message);
    expect(errors).toEqual([
      'Creating service "bad.formatter" of module "bad" failed.',
      'Creating service for test.Formatter of module "bad" failed.',
    ]);
  });
});
