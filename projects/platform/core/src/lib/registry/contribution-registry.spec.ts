import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { memoryStorage } from '../storage/memory-storage';
import { StorageService } from '../storage/storage-service';
import { ContributionRegistry } from './contribution-registry';
import { LayerDefinition } from './layer';

async function registry(storage: StorageService = memoryStorage()) {
  return (await createTestPlatform({ storage })).registry;
}

const ids = (r: ContributionRegistry, folder: string) =>
  r
    .folder(folder)
    .entries()
    .map((e) => e.id);

describe('ContributionRegistry', () => {
  describe('merging layers', () => {
    it('orders entries by position, then contribution order, with unpositioned entries last', async () => {
      const r = await registry();
      r.addLayer('a', {
        'Menu/File': [
          { id: 'exit', position: 900 },
          { id: 'loose' },
          { id: 'open', position: 100 },
        ],
      });
      r.addLayer('b', {
        'Menu/File': [
          { id: 'save', position: 200 },
          { id: 'tie', position: 100 },
          { id: 'loose2' },
        ],
      });

      expect(ids(r, 'Menu/File')).toEqual(['open', 'tie', 'save', 'exit', 'loose', 'loose2']);
    });

    it('merges entries with the same id: attributes in order, later position, ref and instance win', async () => {
      const r = await registry();
      const first = () => 'first';
      const second = () => 'second';
      r.addLayer('a', {
        Toolbars: [{ id: 'x', position: 10, attrs: { label: 'X', icon: 'a' }, instance: first }],
      });
      r.addLayer('b', {
        Toolbars: [{ id: 'x', position: 20, attrs: { icon: 'b' }, instance: second }],
      });

      const [entry] = r.folder('Toolbars').entries();
      expect(entry?.position).toBe(20);
      expect(entry?.attrs).toEqual({ label: 'X', icon: 'b' });
      expect(entry?.contributors).toEqual(['a', 'b']);
      expect(await entry?.instance()).toBe('second');
    });

    it('normalises folder paths', async () => {
      const r = await registry();
      r.addLayer('a', {
        '/Menu/File/': [{ id: 'one', position: 1 }],
        'Menu//File': [{ id: 'two', position: 2 }],
      });
      expect(ids(r, 'Menu/File/')).toEqual(['one', 'two']);
      expect(r.folder('/Menu/File')).toBe(r.folder('Menu/File'));
    });

    it('updates folders live as layers come and go, and replaces a layer of the same source', async () => {
      const r = await registry();
      const file = computed(() => ids(r, 'Menu/File'));
      expect(file()).toEqual([]);

      r.addLayer('a', { 'Menu/File': [{ id: 'open' }] });
      expect(file()).toEqual(['open']);
      r.addLayer('a', { 'Menu/File': [{ id: 'reopen' }] });
      expect(file()).toEqual(['reopen']);
      r.removeLayer('a');
      expect(file()).toEqual([]);
      expect(r.sources()).toEqual([]);
    });

    it('keeps the entries array when an unrelated folder changes', async () => {
      const r = await registry();
      r.addLayer('a', { 'Menu/File': [{ id: 'open', attrs: { label: 'Open' } }] });
      const before = r.folder('Menu/File').entries();
      r.addLayer('b', { 'Menu/Edit': [{ id: 'copy' }] });
      expect(r.folder('Menu/File').entries()).toBe(before);
    });

    it('lists folder paths and subfolders', async () => {
      const r = await registry();
      r.addLayer('a', {
        Menu: [
          { id: 'Edit', position: 200 },
          { id: 'File', position: 100 },
        ],
        'Menu/File': [{ id: 'open' }],
        'Menu/Edit': [{ id: 'copy' }],
        'Menu/View/Toolbars': [{ id: 'main' }],
      });
      expect(r.paths()).toEqual([
        'Menu',
        'Menu/Edit',
        'Menu/File',
        'Menu/View',
        'Menu/View/Toolbars',
      ]);
      expect(r.folder('Menu').subfolders()).toEqual(['File', 'Edit', 'View']);
      expect(r.folder('').subfolders()).toEqual(['Menu']);
      expect(r.folder('Menu/File').subfolders()).toEqual([]);
    });

    it('finds single entries by path', async () => {
      const r = await registry();
      r.addLayer('a', { 'Actions/Edit': [{ id: 'delete' }], Top: [{ id: 'root' }] });
      expect(r.entry('Actions/Edit/delete')?.path).toBe('Actions/Edit/delete');
      expect(r.entry('Top/root')?.folder).toBe('Top');
      expect(r.entry('Actions/Edit/missing')).toBeNull();
      expect(r.entry('nofolder')).toBeNull();
    });
  });

  describe('hiding', () => {
    it('hides entries of other modules, and pure hiding markers are not listed', async () => {
      const r = await registry();
      r.addLayer('platform', { 'Menu/File': [{ id: 'new' }, { id: 'open' }, { id: 'exit' }] });
      r.addLayer('branding', {
        'Menu/File': [
          { id: 'hide-new', hidden: ['new', 'hide-new'] },
          { id: 'quit', hidden: ['exit'], position: 1 },
        ],
      });
      expect(ids(r, 'Menu/File')).toEqual(['quit', 'open']);
    });

    it('brings hidden entries back when the hiding module goes', async () => {
      const r = await registry();
      r.addLayer('platform', { Toolbars: [{ id: 'save' }] });
      r.addLayer('hider', { Toolbars: [{ id: 'x', hidden: ['save'] }] });
      expect(ids(r, 'Toolbars')).toEqual([]);
      r.removeLayer('hider');
      expect(ids(r, 'Toolbars')).toEqual(['save']);
    });
  });

  describe('links (ref)', () => {
    const actions: LayerDefinition = {
      'Actions/Edit': [
        {
          id: 'delete',
          attrs: { label: 'Delete', icon: 'trash' },
          instance: () => ({ run: 'delete' }),
        },
      ],
    };

    it('takes the target attributes and instance, overridden by its own attributes', async () => {
      const r = await registry();
      r.addLayer('actions', actions);
      r.addLayer('menus', {
        'Menu/Edit': [
          { id: 'delete', ref: 'Actions/Edit/delete', position: 300, attrs: { label: 'Remove' } },
        ],
      });

      const [link] = r.folder('Menu/Edit').entries();
      expect(link?.ref).toBe('Actions/Edit/delete');
      expect(link?.position).toBe(300);
      expect(link?.attrs).toEqual({ label: 'Remove', icon: 'trash' });
      expect(link?.hasInstance).toBe(true);
      const target = r.entry('Actions/Edit/delete');
      expect(await link?.instance()).toBe(await target?.instance());
    });

    it('follows chains of links', async () => {
      const r = await registry();
      r.addLayer('actions', actions);
      r.addLayer('menus', {
        'Menu/Edit': [{ id: 'delete', ref: 'Actions/Edit/delete' }],
        Toolbars: [{ id: 'delete', ref: '/Menu/Edit/delete/' }],
      });
      expect(r.folder('Toolbars').entries()[0]?.attrs['label']).toBe('Delete');
    });

    it('drops broken links and link cycles, with a warning', async () => {
      const test = await createTestPlatform();
      const r = test.registry;
      r.addLayer('menus', {
        A: [
          { id: 'broken', ref: 'Actions/missing' },
          { id: 'loop', ref: 'B/loop' },
          { id: 'self', ref: 'A/self' },
          { id: 'ok' },
        ],
        B: [{ id: 'loop', ref: 'A/loop' }],
      });
      expect(ids(r, 'A')).toEqual(['ok']);
      expect(ids(r, 'B')).toEqual([]);
      const warnings = test.log
        .records()
        .filter((rec) => rec.level === 'warn')
        .map((rec) => rec.message);
      expect(warnings).toContain(
        'Registry link "A/broken" points to "Actions/missing", which does not exist or is hidden, so it is not shown.',
      );
      expect(warnings.some((w) => w.includes('link cycle'))).toBe(true);
    });

    it('updates links when their target changes', async () => {
      const r = await registry();
      r.addLayer('menus', { Menu: [{ id: 'delete', ref: 'Actions/delete' }] });
      expect(ids(r, 'Menu')).toEqual([]);
      r.addLayer('actions', { Actions: [{ id: 'delete', attrs: { label: 'Delete' } }] });
      expect(r.folder('Menu').entries()[0]?.attrs).toEqual({ label: 'Delete' });
    });
  });

  describe('instances', () => {
    it('creates an instance once, lazily, and remembers it', async () => {
      const r = await registry();
      const factory = vi.fn(() => ({ created: true }));
      r.addLayer('a', { Services: [{ id: 'svc', instance: factory }] });
      const [entry] = r.folder('Services').entries();

      expect(factory).not.toHaveBeenCalled();
      expect(entry?.loadedInstance()).toBeUndefined();
      const value = await entry?.instance();
      expect(await entry?.instance()).toBe(value);
      expect(entry?.loadedInstance()).toBe(value);
      expect(factory).toHaveBeenCalledTimes(1);
    });

    it('loads asynchronous instances, and retries after a failure', async () => {
      const r = await registry();
      let attempt = 0;
      r.addLayer('a', {
        Views: [
          {
            id: 'view',
            instance: () => {
              attempt++;
              return attempt === 1
                ? Promise.reject(new Error('offline'))
                : Promise.resolve('loaded');
            },
          },
        ],
      });
      const [entry] = r.folder('Views').entries();
      await expect(entry?.instance()).rejects.toThrow('offline');
      expect(entry?.loadedInstance()).toBeUndefined();
      expect(await entry?.instance()).toBe('loaded');
      expect(entry?.loadedInstance()).toBe('loaded');
    });

    it('rejects for entries without an instance, and for factories that throw', async () => {
      const r = await registry();
      r.addLayer('a', {
        F: [
          { id: 'data', attrs: { x: 1 } },
          {
            id: 'throws',
            instance: () => {
              throw new Error('bad');
            },
          },
          {
            id: 'throws-string',
            instance: () => {
              // eslint-disable-next-line @typescript-eslint/only-throw-error -- testing a non-Error throw
              throw 'bad string';
            },
          },
        ],
      });
      const [data, throws, throwsString] = r.folder('F').entries();
      expect(data?.hasInstance).toBe(false);
      expect(data?.loadedInstance()).toBeUndefined();
      await expect(data?.instance()).rejects.toThrow('has no instance');
      await expect(throws?.instance()).rejects.toThrow('bad');
      await expect(throwsString?.instance()).rejects.toThrow('bad string');
    });
  });

  describe('user overlay', () => {
    it('hides, shows, reorders and adds entries', async () => {
      const r = await registry();
      r.addLayer('a', {
        Toolbars: [
          { id: 'new', position: 1 },
          { id: 'open', position: 2 },
          { id: 'save', position: 3 },
        ],
      });
      r.addLayer('a2', { Actions: [{ id: 'print', attrs: { label: 'Print' } }] });

      r.overlay.hide('Toolbars', 'open');
      expect(ids(r, 'Toolbars')).toEqual(['new', 'save']);

      r.overlay.setOrder('Toolbars', ['save', 'save', 'new']);
      expect(ids(r, 'Toolbars')).toEqual(['save', 'new']);

      r.overlay.show('Toolbars', 'open');
      expect(ids(r, 'Toolbars')).toEqual(['save', 'new', 'open']);

      r.overlay.add('Toolbars', { id: 'print', ref: 'Actions/print' });
      const print = r
        .folder('Toolbars')
        .entries()
        .find((e) => e.id === 'print');
      expect(print?.contributors).toEqual(['user']);
      expect(print?.attrs).toEqual({ label: 'Print' });
    });

    it('removes user entries, or hides module entries', async () => {
      const r = await registry();
      r.addLayer('a', { Toolbars: [{ id: 'save' }] });
      r.overlay.add('Toolbars', { id: 'mine' });
      r.overlay.add('Toolbars', { id: 'mine', attrs: { replaced: true } });
      expect(r.overlay.folder('Toolbars').added).toEqual([
        { id: 'mine', attrs: { replaced: true } },
      ]);

      r.overlay.remove('Toolbars', 'mine');
      r.overlay.remove('Toolbars', 'save');
      expect(ids(r, 'Toolbars')).toEqual([]);
      expect(r.overlay.folder('Toolbars')).toEqual({ hidden: ['save'] });
    });

    it('overrides attributes, for example a changed shortcut', async () => {
      const r = await registry();
      r.addLayer('a', { Shortcuts: [{ id: 'save', attrs: { key: 'Ctrl+S', label: 'Save' } }] });
      r.overlay.setAttributes('Shortcuts', 'save', { key: 'Ctrl+Alt+S' });
      expect(r.entry('Shortcuts/save')?.attrs).toEqual({ key: 'Ctrl+Alt+S', label: 'Save' });
      expect(r.entry('Shortcuts/save')?.contributors).toEqual(['a', 'user']);

      r.overlay.setAttributes('Shortcuts', 'save', { key: undefined });
      expect(r.entry('Shortcuts/save')?.attrs['key']).toBe('Ctrl+S');
      expect(r.overlay.data()).toEqual({});

      r.overlay.setAttributes('Shortcuts', 'ghost', { key: 'x' });
      expect(r.entry('Shortcuts/ghost')).toBeNull();
    });

    it('keeps choices about entries of a module that is gone', async () => {
      const r = await registry();
      r.overlay.hide('Toolbars', 'save');
      r.addLayer('a', { Toolbars: [{ id: 'save' }] });
      expect(ids(r, 'Toolbars')).toEqual([]);
      expect(r.paths()).toEqual(['Toolbars']);
    });

    it('resets one folder with its subfolders, or everything', async () => {
      const r = await registry();
      r.overlay.hide('Toolbars', 'a');
      r.overlay.hide('Toolbars/File', 'b');
      r.overlay.hide('ToolbarsOther', 'c');
      r.overlay.hide('Menu', 'd');
      expect(r.overlay.isCustomized()).toBe(true);

      r.overlay.reset('Toolbars');
      expect(Object.keys(r.overlay.data())).toEqual(['ToolbarsOther', 'Menu']);
      r.overlay.reset();
      expect(r.overlay.data()).toEqual({});
      expect(r.overlay.isCustomized()).toBe(false);
    });

    it('persists through the storage service and loads at startup', async () => {
      const storage = memoryStorage();
      const first = await registry(storage);
      first.overlay.hide('Toolbars', 'save');
      first.overlay.setOrder('Menu', ['b', 'a']);
      await first.overlay.flush();

      TestBed.resetTestingModule();
      const second = await registry(storage);
      second.addLayer('a', {
        Toolbars: [{ id: 'save' }, { id: 'open' }],
        Menu: [{ id: 'a' }, { id: 'b' }],
      });
      expect(ids(second, 'Toolbars')).toEqual(['open']);
      expect(ids(second, 'Menu')).toEqual(['b', 'a']);
    });

    it('survives a malformed or unreadable stored overlay, and failed saves', async () => {
      const malformed = memoryStorage();
      await malformed.set('meridian.registry', 'overlay', 'not an object');
      const test = await createTestPlatform({ storage: malformed });
      expect(test.registry.overlay.data()).toEqual({});
      expect(
        test.log.records().some((r) => r.message === 'Ignoring a malformed registry overlay.'),
      ).toBe(true);

      TestBed.resetTestingModule();
      const broken = memoryStorage();
      vi.spyOn(broken, 'get').mockRejectedValue(new Error('disk'));
      vi.spyOn(broken, 'set').mockRejectedValue(new Error('full'));
      const other = await createTestPlatform({ storage: broken });
      other.registry.overlay.hide('A', 'b');
      await other.registry.overlay.flush();
      const errors = other.log
        .records()
        .filter((r) => r.level === 'error')
        .map((r) => r.message);
      expect(errors).toContain('Cannot load the registry overlay.');
      expect(errors).toContain('Cannot save the registry overlay.');
    });
  });
});
