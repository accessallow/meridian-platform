import { TestBed } from '@angular/core/testing';
import { ActionService } from '@meridian/actions';
import { MemoryStorage, memoryStorage } from '@meridian/core';
import { PluginService } from '@meridian/plugins';
import { BRANDING, MainWindow, provideMeridianShell, ShellStartup } from '@meridian/shell';
import { expectDescriptorMatchesPackage } from '@meridian/testing';
import { WindowManager } from '@meridian/windows';
import packageJson from '../../package.json';
import { missionOptions } from './mission';
import { missionModule } from './mission-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

async function boot() {
  TestBed.configureTestingModule({
    providers: [
      provideMeridianShell({
        ...missionOptions(memoryStorage()),
        unloadGuard: false,
        logSinks: [],
      }),
    ],
  });
  return TestBed.inject(ShellStartup).start();
}

describe('missionModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(missionModule, packageJson);
  });
});

describe('missionOptions', () => {
  it('persists in the browser by default', () => {
    expect(missionOptions().storage).not.toBeInstanceOf(MemoryStorage);
  });

  it('boots branded and without diagnostics, with the globe in front and the Guide open', async () => {
    const report = await boot();
    expect(TestBed.inject(BRANDING).applicationName).toBe('Meridian Mission Control');
    expect(report?.enabled).toEqual(expect.arrayContaining(['mc.branding', 'mc.studio']));
    expect(report?.diagnostics).toEqual([]);
    const windows = TestBed.inject(WindowManager);
    expect(windows.isOpen('mc.welcome')).toBe(true);
    expect(windows.showing()).toContain('mc.globeView');
    expect(windows.showing()).toContain('mc.guide');
  });

  it('reads its plugin catalogue from beside the page', async () => {
    await boot();
    expect(TestBed.inject(PluginService).catalogues).toEqual([
      new URL('plugins/catalog.json', location.href).href,
    ]);
  });

  it('says what is simulated, and its buttons run actions', async () => {
    await boot();
    await TestBed.inject(WindowManager).open('mc.welcome');
    const fixture = TestBed.createComponent(MainWindow);
    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(host.querySelector('mc-welcome-view h1')?.textContent).toBe(
        'Meridian Mission Control',
      );
    }, PATIENT);
    expect(host.querySelector('mc-welcome-view')?.textContent).toContain('faults are invented');
    const perform = vi.spyOn(TestBed.inject(ActionService), 'perform');
    host.querySelectorAll<HTMLButtonElement>('mc-welcome-view button')[1]?.click();
    expect(perform).toHaveBeenCalledWith('meridian.shell.commandPalette');
  });
});
