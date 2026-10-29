import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { memoryStorage } from '../storage/memory-storage';
import { StorageService } from '../storage/storage-service';
import { PreferencesService } from './preferences';

async function preferences(storage: StorageService = memoryStorage()) {
  const test = await createTestPlatform({ storage });
  return { service: test.inject(PreferencesService), log: test.log };
}

describe('Preferences', () => {
  it('reads defaults, then stored values, as signals', async () => {
    const { service } = await preferences();
    const prefs = service.forModule('crm.editor');
    const autosave = prefs.get('autosave', true);
    const label = computed(() => (autosave() ? 'on' : 'off'));

    expect(autosave()).toBe(true);
    expect(autosave.key).toBe('autosave');
    expect(autosave.defaultValue).toBe(true);
    autosave.set(false);
    expect(label()).toBe('off');
    autosave.reset();
    expect(label()).toBe('on');
  });

  it('returns the same preference for the same key and namespace', async () => {
    const { service } = await preferences();
    expect(service.forModule('a')).toBe(service.forModule('a'));
    expect(service.forModule('a').get('x', 1)).toBe(service.forModule('a').get('x', 1));
    expect(service.forModule('a')).not.toBe(service.forModule('b'));
  });

  it('persists values and loads them in a new session', async () => {
    const storage = memoryStorage();
    const first = (await preferences(storage)).service.forModule('crm.editor');
    first.get('fontSize', 12).set(14);
    first.get('theme', 'light').set('dark');
    await vi.waitFor(async () => {
      expect(await storage.keys('prefs/crm.editor')).toEqual(['fontSize', 'theme']);
    });

    TestBed.resetTestingModule();
    const second = (await preferences(storage)).service.forModule('crm.editor');
    await second.ready;
    expect(second.get('fontSize', 12)()).toBe(14);
    expect(second.keys()).toEqual(['fontSize', 'theme']);
  });

  it('ignores a stored value of the wrong type', async () => {
    const storage = memoryStorage();
    await storage.set('prefs/a', 'size', 'large');
    const prefs = (await preferences(storage)).service.forModule('a');
    await prefs.ready;
    expect(prefs.get('size', 12)()).toBe(12);
  });

  it('lets values written before loading finished win', async () => {
    const storage = memoryStorage();
    await storage.set('prefs/a', 'x', 'stored');
    const prefs = (await preferences(storage)).service.forModule('a');
    prefs.get('x', 'default').set('fresh');
    await prefs.ready;
    expect(prefs.get('x', 'default')()).toBe('fresh');
  });

  it('notifies listeners of changes, resets and clears', async () => {
    const { service } = await preferences();
    const prefs = service.forModule('a');
    const changes: [string, unknown][] = [];
    const stop = prefs.onChange((key, value) => changes.push([key, value]));

    prefs.get('a', 0).set(1);
    prefs.get('b', '').set('two');
    prefs.get('a', 0).reset();
    prefs.clear();
    stop();
    prefs.get('a', 0).set(5);

    expect(changes).toEqual([
      ['a', 1],
      ['b', 'two'],
      ['a', undefined],
      ['b', undefined],
    ]);
    expect(prefs.keys()).toEqual(['a']);
  });

  it('logs storage failures instead of throwing', async () => {
    const storage = memoryStorage();
    vi.spyOn(storage, 'keys').mockRejectedValue(new Error('disk'));
    vi.spyOn(storage, 'set').mockRejectedValue(new Error('full'));
    const { service, log } = await preferences(storage);
    const prefs = service.forModule('a');
    await prefs.ready;
    prefs.get('x', 1).set(2);
    expect(prefs.get('x', 1)()).toBe(2);
    await vi.waitFor(() => {
      const errors = log
        .records()
        .filter((r) => r.level === 'error')
        .map((r) => r.message);
      expect(errors).toEqual(
        expect.arrayContaining(['Cannot load preferences "a".', 'Cannot persist preferences "a".']),
      );
    });
  });
});
