import { TestBed } from '@angular/core/testing';
import { coreModule, defineModule, memoryStorage } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { mimeChain, MimeRegistry, registerMimeTypes, UNKNOWN_MIME_TYPE } from './mime';
import {
  baseName,
  checkName,
  isWithin,
  joinPath,
  MemoryResourceProvider,
  normalizePath,
  parentPath,
  ResourceEvent,
  StorageResourceProvider,
} from './resource-provider';
import { RESOURCE_PROVIDER, ResourceSystem } from './resource-system';
import { UndoableEdit, UndoRedoManager } from './undo-redo';

describe('paths', () => {
  it('normalises, splits and joins paths', () => {
    expect(normalizePath('a//b/./c/../d/')).toBe('/a/b/d');
    expect(normalizePath('')).toBe('/');
    expect(parentPath('/a/b')).toBe('/a');
    expect(parentPath('/a')).toBe('/');
    expect(parentPath('/')).toBeNull();
    expect(baseName('/a/b.txt')).toBe('b.txt');
    expect(joinPath('/a', 'b')).toBe('/a/b');
    expect(isWithin('/a/b', '/a')).toBe(true);
    expect(isWithin('/ab', '/a')).toBe(false);
    expect(isWithin('/x', '/')).toBe(true);
    expect(() => {
      checkName('a/b');
    }).toThrow('not a valid name');
    expect(() => {
      checkName(' ');
    }).toThrow();
  });
});

describe('MemoryResourceProvider', () => {
  it('reads, writes, lists, moves and deletes, reporting each change', async () => {
    const provider = new MemoryResourceProvider({ '/notes/todo.txt': 'milk' });
    const events: ResourceEvent[] = [];
    const stop = provider.watch((e) => events.push(e));
    provider.watch(() => {
      throw new Error('ignored');
    });
    expect((await provider.list('/')).map((e) => [e.path, e.isFolder])).toEqual([['/notes', true]]);
    expect(await provider.read('/notes/todo.txt')).toBe('milk');
    const written = await provider.write('/notes/todo.txt', 'milk, eggs');
    expect(written.size).toBe(10);
    await provider.write('/notes/b.txt', 'b');
    await provider.createFolder('/notes/sub');
    await provider.write('/notes/sub/c.txt', 'c');
    expect((await provider.list('/notes')).map((e) => baseName(e.path))).toEqual([
      'b.txt',
      'sub',
      'todo.txt',
    ]);
    await provider.setAttributes('/notes/b.txt', { color: 'red', gone: undefined });
    expect((await provider.stat('/notes/b.txt'))?.attributes).toEqual({ color: 'red' });
    await provider.setAttributes('/notes/b.txt', { color: undefined });
    expect((await provider.stat('/notes/b.txt'))?.attributes).toEqual({});
    const moved = await provider.move('/notes/sub', '/archive');
    expect(moved.isFolder).toBe(true);
    expect(await provider.read('/archive/c.txt')).toBe('c');
    expect(await provider.stat('/notes/sub/c.txt')).toBeNull();
    await provider.delete('/archive');
    expect(await provider.stat('/archive/c.txt')).toBeNull();
    expect(events.map((e) => e.type)).toEqual([
      'changed',
      'created',
      'created',
      'created',
      'attributes',
      'attributes',
      'moved',
      'deleted',
    ]);
    expect(events[6]).toEqual({ type: 'moved', path: '/archive', oldPath: '/notes/sub' });
    stop();
    await provider.write('/x.txt', '');
    expect(events).toHaveLength(8);
  });

  it('refuses invalid operations', async () => {
    const provider = new MemoryResourceProvider({ '/a/b.txt': 'b' });
    await expect(provider.read('/a')).rejects.toThrow('is not a file');
    await expect(provider.list('/a/b.txt')).rejects.toThrow('is not a folder');
    await expect(provider.write('/a', 'x')).rejects.toThrow('is a folder');
    await expect(provider.write('/missing/x.txt', 'x')).rejects.toThrow('is not a folder');
    await expect(provider.createFolder('/a')).rejects.toThrow('already exists');
    await expect(provider.delete('/')).rejects.toThrow('root');
    await expect(provider.delete('/nope')).rejects.toThrow('does not exist');
    await expect(provider.move('/', '/x')).rejects.toThrow('root');
    await expect(provider.move('/nope', '/x')).rejects.toThrow('does not exist');
    await expect(provider.move('/a', '/a/b.txt')).rejects.toThrow('already exists');
    await expect(provider.move('/a', '/a/inner')).rejects.toThrow('into itself');
    await expect(provider.setAttributes('/nope', {})).rejects.toThrow('does not exist');
  });
});

describe('StorageResourceProvider', () => {
  it('seeds empty storage, persists changes and loads them again', async () => {
    const storage = memoryStorage();
    const first = new StorageResourceProvider(storage, 'test.files', { '/a/one.txt': '1' });
    expect(await first.read('/a/one.txt')).toBe('1');
    await first.write('/a/two.txt', '2');
    await first.move('/a/one.txt', '/a/uno.txt');
    await first.delete('/a/two.txt');
    await storage.set('test.files', '/broken', 'not an entry');
    const second = new StorageResourceProvider(storage, 'test.files', { '/ignored.txt': 'x' });
    expect((await second.list('/a')).map((e) => e.path)).toEqual(['/a/uno.txt']);
    expect(await second.stat('/ignored.txt')).toBeNull();
    expect(await second.stat('/broken')).toBeNull();
  });
});

describe('ResourceSystem', () => {
  let system: ResourceSystem;
  let provider: MemoryResourceProvider;

  beforeEach(async () => {
    provider = new MemoryResourceProvider({ '/docs/a.txt': 'A', '/docs/b.json': '{}' });
    const test = await createTestPlatform({
      modules: [coreModule],
      providers: [{ provide: RESOURCE_PROVIDER, useValue: provider }],
    });
    system = test.inject(ResourceSystem);
  });

  it('keeps one live handle per path', async () => {
    const root = await system.root();
    expect(root.isFolder).toBe(true);
    expect(root.name()).toBe('');
    const [docs] = await root.children();
    expect(docs?.name()).toBe('docs');
    const a = await system.find('/docs/a.txt');
    expect(await system.find('docs/a.txt')).toBe(a);
    expect(a?.extension()).toBe('txt');
    expect(await a?.parent()).toBe(docs);
    expect(await root.parent()).toBeNull();
    expect(await system.find('/missing')).toBeNull();
  });

  it('follows writes, renames, moves, attributes and deletes', async () => {
    const docs = await system.find('/docs');
    const a = await system.find('/docs/a.txt');
    if (!docs || !a) throw new Error('missing');
    const seen: string[] = [];
    const stop = system.onChange((e) => seen.push(`${e.type} ${e.path}`));
    system.onChange(() => {
      throw new Error('ignored');
    });
    const before = docs.childrenVersion();
    await a.write('AA');
    expect(a.size()).toBe(2);
    expect(await a.read()).toBe('AA');
    await a.rename('renamed.txt');
    expect(a.path()).toBe('/docs/renamed.txt');
    expect(await system.find('/docs/renamed.txt')).toBe(a);
    expect(docs.childrenVersion()).toBeGreaterThan(before);
    await a.setAttribute('pinned', true);
    expect(a.attributes()).toEqual({ pinned: true });
    const archive = await (await system.root()).createFolder('archive');
    await a.moveTo(archive);
    expect(a.path()).toBe('/archive/renamed.txt');
    const created = await archive.createFile('c.txt', 'C');
    await expect(archive.createFile('c.txt')).rejects.toThrow('already exists');
    expect((await archive.children()).map((c) => c.name())).toEqual(['c.txt', 'renamed.txt']);
    await archive.delete();
    expect(a.valid()).toBe(false);
    expect(created.valid()).toBe(false);
    await provider.write('/docs/b.json', '{"x":1}');
    await vi.waitFor(() => {
      expect(seen.at(-1)).toBe('changed /docs/b.json');
    });
    const b = await system.find('/docs/b.json');
    const version = b?.contentVersion() ?? 0;
    await provider.write('/docs/b.json', '[]');
    expect(b?.contentVersion()).toBe(version + 1);
    stop();
    expect(seen).toContain('moved /archive/renamed.txt');
  });

  it('needs a root folder', async () => {
    TestBed.resetTestingModule();
    const empty = new MemoryResourceProvider();
    vi.spyOn(empty, 'stat').mockResolvedValue(null);
    const test = await createTestPlatform({
      modules: [coreModule],
      providers: [{ provide: RESOURCE_PROVIDER, useValue: empty }],
    });
    await expect(test.inject(ResourceSystem).root()).rejects.toThrow('no root folder');
  });
});

describe('MIME types', () => {
  it('follows the MIME chain', () => {
    expect(mimeChain('text/x-customer+json')).toEqual([
      'text/x-customer+json',
      'application/json',
      'text/plain',
    ]);
    expect(mimeChain('application/json')).toEqual(['application/json', 'text/plain']);
    expect(mimeChain('image/png')).toEqual(['image/png']);
    expect(mimeChain('text/plain')).toEqual(['text/plain']);
  });

  it('resolves names by suffix, then extension, and gives icons', async () => {
    const test = await createTestPlatform({
      modules: [
        coreModule,
        defineModule({
          id: 'test.mime',
          displayName: 'MIME',
          version: '1.0.0',
          layer: registerMimeTypes(
            { mimeType: 'application/json', extensions: ['JSON'], position: 200 },
            {
              mimeType: 'text/x-customer+json',
              suffixes: ['.customer.json'],
              displayName: 'Customer',
              icon: 'users',
              position: 100,
            },
          ),
        }),
      ],
    });
    const mime = test.inject(MimeRegistry);
    expect(mime.resolve('acme.customer.json')).toBe('text/x-customer+json');
    expect(mime.resolve('data.Json')).toBe('application/json');
    expect(mime.resolve('README')).toBe(UNKNOWN_MIME_TYPE);
    expect(mime.resolve('x', true)).toBe('folder');
    expect(mime.find('text/x-customer+json')?.displayName).toBe('Customer');
    expect(mime.find('application/json')?.displayName).toBe('application/json');
    expect(mime.iconOf('text/x-customer+json')).toBe('users');
    expect(mime.iconOf('application/json')).toBe('file');
    expect(mime.iconOf('folder')).toBe('folder');
  });
});

describe('UndoRedoManager', () => {
  function counter() {
    const state = { value: 0 };
    const edit = (by: number, label = `+${String(by)}`): UndoableEdit => {
      state.value += by;
      return {
        label,
        undo: () => ((state.value -= by), undefined),
        redo: () => ((state.value += by), undefined),
      };
    };
    return { state, edit };
  }

  it('undoes and redoes, clearing redo on new edits', () => {
    const undo = new UndoRedoManager();
    const { state, edit } = counter();
    expect(undo.canUndo()).toBe(false);
    undo.addEdit(edit(1));
    undo.addEdit(edit(2));
    expect(undo.undoLabel()).toBe('+2');
    undo.undo();
    expect(state.value).toBe(1);
    expect(undo.redoLabel()).toBe('+2');
    expect(undo.history()).toEqual([
      { label: '+1', done: true },
      { label: '+2', done: false },
    ]);
    undo.redo();
    expect(state.value).toBe(3);
    undo.undo();
    undo.addEdit(edit(5));
    expect(undo.canRedo()).toBe(false);
    undo.redo();
    undo.discardAllEdits();
    undo.undo();
    expect(state.value).toBe(6);
    expect(undo.canUndo()).toBe(false);
  });

  it('groups compound edits, merges, seals, limits and ignores edits while applying', () => {
    const undo = new UndoRedoManager({ limit: 2 });
    const { state, edit } = counter();
    undo.compound('Both', () => {
      undo.addEdit(edit(1));
      undo.addEdit(edit(10));
    });
    undo.beginCompound('Empty');
    undo.endCompound();
    expect(undo.history()).toEqual([{ label: 'Both', done: true }]);
    undo.undo();
    expect(state.value).toBe(0);
    undo.redo();
    expect(state.value).toBe(11);

    const merging: UndoableEdit & { count: number } = {
      label: 'Typing',
      count: 1,
      undo: () => undefined,
      redo: () => undefined,
      merge: () => (merging.count++, true),
    };
    undo.addEdit(merging);
    undo.addEdit(edit(0, 'absorbed'));
    expect(merging.count).toBe(2);
    undo.seal();
    undo.addEdit(edit(0, 'separate'));
    expect(undo.history().map((h) => h.label)).toEqual(['Typing', 'separate']);

    const reentrant: UndoableEdit = {
      label: 'Re-entrant',
      undo: () => {
        expect(undo.isApplying).toBe(true);
        undo.addEdit(edit(100));
      },
      redo: () => undefined,
    };
    undo.addEdit(reentrant);
    undo.undo();
    expect(undo.history().map((h) => [h.label, h.done])).toEqual([
      ['separate', true],
      ['Re-entrant', false],
    ]);
    expect(undo.isApplying).toBe(false);
    expect(new UndoRedoManager({ limit: 0 })).toBeInstanceOf(UndoRedoManager);
  });
});
