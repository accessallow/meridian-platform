import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { defaultStorage, IndexedDbStorage, indexedDbStorage } from './indexed-db-storage';
import { MemoryStorage, memoryStorage } from './memory-storage';
import { StorageService } from './storage-service';

let databases = 0;
const implementations: [string, () => StorageService][] = [
  ['MemoryStorage', () => memoryStorage()],
  [
    'IndexedDbStorage',
    () =>
      indexedDbStorage(`test-${String(++databases)}`, {
        factory: new IDBFactory(),
        keyRange: IDBKeyRange,
      }),
  ],
];

describe.each(implementations)('%s', (_name, create) => {
  let storage: StorageService;
  beforeEach(() => {
    storage = create();
  });

  it('stores, reads and deletes values per namespace', async () => {
    await storage.set('prefs', 'theme', 'dark');
    await storage.set('other', 'theme', 'light');

    expect(await storage.get('prefs', 'theme')).toBe('dark');
    expect(await storage.get('other', 'theme')).toBe('light');
    expect(await storage.get('prefs', 'missing')).toBeUndefined();

    await storage.delete('prefs', 'theme');
    expect(await storage.get('prefs', 'theme')).toBeUndefined();
    expect(await storage.get('other', 'theme')).toBe('light');
    await storage.delete('prefs', 'never-existed');
  });

  it('round-trips structured values as copies', async () => {
    const value = { layout: { split: [0.3, 0.7] }, when: new Date(0) };
    await storage.set('windows', 'layout', value);
    value.layout.split[0] = 1;

    const stored = (await storage.get('windows', 'layout')) as typeof value;
    expect(stored.layout.split).toEqual([0.3, 0.7]);
    expect(stored.when).toEqual(new Date(0));
    stored.layout.split[1] = 0;
    expect(((await storage.get('windows', 'layout')) as typeof value).layout.split).toEqual([
      0.3, 0.7,
    ]);
  });

  it('lists and clears the keys of one namespace only', async () => {
    await storage.set('a', 'zeta', 1);
    await storage.set('a', 'alpha', 2);
    await storage.set('ab', 'other', 3);
    await storage.set('b', 'x', 4);

    expect(await storage.keys('a')).toEqual(['alpha', 'zeta']);
    expect(await storage.keys('empty')).toEqual([]);

    await storage.clear('a');
    expect(await storage.keys('a')).toEqual([]);
    expect(await storage.keys('ab')).toEqual(['other']);
    expect(await storage.get('b', 'x')).toBe(4);
  });

  it('overwrites values', async () => {
    await storage.set('n', 'k', 1);
    await storage.set('n', 'k', 2);
    expect(await storage.get('n', 'k')).toBe(2);
  });
});

describe('IndexedDbStorage', () => {
  it('persists across connections to the same database', async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbStorage('shared', { factory, keyRange: IDBKeyRange });
    await first.set('n', 'k', 'kept');
    await first.close();
    await first.close();

    const second = new IndexedDbStorage('shared', { factory, keyRange: IDBKeyRange });
    expect(await second.get('n', 'k')).toBe('kept');
    expect(await first.get('n', 'k')).toBe('kept');
  });

  it('falls back to memory when the database cannot be opened', async () => {
    const request: { error: null; onerror: (() => void) | null } = { error: null, onerror: null };
    const factory = {
      open: () => {
        setTimeout(() => request.onerror?.());
        return request;
      },
    } as unknown as IDBFactory;
    const storage = new IndexedDbStorage('broken', { factory, keyRange: IDBKeyRange });
    expect(storage.unavailable).toBeNull();
    expect(await storage.get('n', 'k')).toBeUndefined();
    expect(storage.unavailable).toBe('Cannot open IndexedDB database "broken".');
    await storage.set('n', 'k', 'session only');
    expect(await storage.get('n', 'k')).toBe('session only');
    expect(await storage.keys('n')).toEqual(['k']);
    await storage.delete('n', 'k');
    await storage.set('n', 'x', 1);
    await storage.clear('n');
    expect(await storage.keys('n')).toEqual([]);
    await storage.close();
  });

  it('falls back to memory when the database does not answer in time', async () => {
    const late: { result: { close: () => void }; onsuccess: (() => void) | null } = {
      result: { close: vi.fn() },
      onsuccess: null,
    };
    const factory = { open: () => late } as unknown as IDBFactory;
    const storage = new IndexedDbStorage('stuck', {
      factory,
      keyRange: IDBKeyRange,
      openTimeoutMs: 10,
    });
    await storage.set('n', 'k', 'v');
    expect(storage.unavailable).toContain('did not open the database "stuck" in time');
    expect(await storage.get('n', 'k')).toBe('v');
    late.onsuccess?.();
    expect(late.result.close).toHaveBeenCalled();
  });

  it('rejects when a value cannot be stored', async () => {
    const storage = new IndexedDbStorage('clone', {
      factory: new IDBFactory(),
      keyRange: IDBKeyRange,
    });
    await expect(storage.set('n', 'k', () => 'functions cannot be cloned')).rejects.toThrow();
  });
});

describe('IndexedDbStorage without IndexedDB', () => {
  it('can be created, and falls back to memory when used', async () => {
    const storage = indexedDbStorage('later');
    expect(await storage.get('n', 'k')).toBeUndefined();
    expect(storage.unavailable).toMatch(/indexedDB is not defined/);
  });
});

describe('defaultStorage', () => {
  it('falls back to memory without IndexedDB, as in jsdom', () => {
    expect(defaultStorage('app')).toBeInstanceOf(MemoryStorage);
  });

  it('uses IndexedDB when the environment has it', () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
    try {
      expect(defaultStorage('app')).toBeInstanceOf(IndexedDbStorage);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
