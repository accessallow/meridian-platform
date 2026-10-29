import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { ExitGuard } from '../lifecycle/lifecycle-manager';
import { defineModule } from '../module/module-descriptor';
import { MemoryStorage, memoryStorage } from '../storage/memory-storage';
import { StorageService } from '../storage/storage-service';
import { MeridianPlatform, provideMeridianPlatform, StartupProgress } from './meridian-platform';

describe('MeridianPlatform', () => {
  it('starts: loads state, installs and enables modules, reporting progress', async () => {
    const test = await createTestPlatform({
      start: false,
      modules: [
        defineModule({ id: 'a', displayName: 'a', version: '1.0.0' }),
        defineModule({ id: 'b', displayName: 'b', version: '1.0.0', dependencies: { ghost: '*' } }),
      ],
    });
    const progress: StartupProgress[] = [];
    const report = await test.platform.start((p) => progress.push(p));

    expect(report.enabled).toEqual(['a']);
    expect(report.failed).toEqual([]);
    expect(report.diagnostics.map((d) => d.code)).toEqual(['missing-dependency']);
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
    expect(progress).toEqual([
      { phase: 'storage', fraction: 0 },
      { phase: 'modules', fraction: 0, moduleId: 'a' },
      { phase: 'done', fraction: 1 },
    ]);
    expect(test.platform.started()).toBe(true);
    expect(
      test.log.records().some((r) => r.level === 'error' && r.message.includes('"ghost"')),
    ).toBe(true);
  });

  it('refuses to start twice', async () => {
    const { platform } = await createTestPlatform();
    await expect(platform.start()).rejects.toThrow('already been started');
  });

  it('starts with progress callbacks optional and no modules', async () => {
    const { platform } = await createTestPlatform({ start: false });
    const report = await platform.start();
    expect(report.enabled).toEqual([]);
  });

  it('marks the main window as showing', async () => {
    const { platform } = await createTestPlatform();
    expect(platform.showing()).toBe(false);
    platform.markShowing();
    expect(platform.showing()).toBe(true);
  });

  it('exposes debug mode', async () => {
    expect((await createTestPlatform({ debug: true })).platform.debug).toBe(true);
    TestBed.resetTestingModule();
    expect((await createTestPlatform()).platform.debug).toBe(false);
  });

  it('installs the unload guard on the window by default, and removes it when destroyed', async () => {
    // jsdom's global document is the one the platform injects as DOCUMENT.
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    await createTestPlatform({
      unloadGuard: true,
      modules: [
        defineModule({
          id: 'g',
          displayName: 'g',
          version: '1.0.0',
          services: [{ token: ExitGuard, useValue: { canExit: () => true } }],
        }),
      ],
    });
    expect(add).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    TestBed.resetTestingModule();
    expect(remove).toHaveBeenCalledWith('beforeunload', expect.any(Function));
  });

  it('defaults to IndexedDB-or-memory storage and the provided options', () => {
    TestBed.configureTestingModule({
      providers: [
        provideMeridianPlatform({
          modules: [],
          locale: 'de',
          defaultLocale: 'en',
          logLevel: 'warn',
        }),
      ],
    });
    const platform = TestBed.inject(MeridianPlatform);
    expect(TestBed.inject(StorageService)).toBeInstanceOf(MemoryStorage);
    expect(platform.i18n.locale()).toBe('de');
    expect(platform.i18n.defaultLocale).toBe('en');
    expect(platform.log.level()).toBe('warn');
  });

  it('uses the given storage', () => {
    const storage = memoryStorage();
    TestBed.configureTestingModule({
      providers: [provideMeridianPlatform({ modules: [], storage })],
    });
    expect(TestBed.inject(MeridianPlatform).storage).toBe(storage);
  });
});
