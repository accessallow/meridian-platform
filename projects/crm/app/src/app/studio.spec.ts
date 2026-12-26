import { TestBed } from '@angular/core/testing';
import { ActionService } from '@meridian/actions';
import { MemoryStorage, memoryStorage, StorageService } from '@meridian/core';
import { BRANDING, MainWindow, provideMeridianShell, ShellStartup, ShellUi } from '@meridian/shell';
import { expectDescriptorMatchesPackage } from '@meridian/testing';
import { WindowManager } from '@meridian/windows';
import packageJson from '../../package.json';
import { checkContrast, DARK_TOKENS, LIGHT_TOKENS } from '@meridian/ui';
import { CRM_BRANDING, LOGO_URI } from '@crm/branding';
import { APPLICATION_NAME, studioOptions } from './studio';
import { studioModule } from './studio-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

async function boot() {
  const storage = memoryStorage();
  TestBed.configureTestingModule({
    providers: [
      provideMeridianShell({ ...studioOptions(storage), unloadGuard: false, logSinks: [] }),
    ],
  });
  const report = await TestBed.inject(ShellStartup).start();
  return { storage, report };
}

describe('CRM branding', () => {
  it('keeps WCAG AA contrast with its colours', () => {
    expect(checkContrast({ ...LIGHT_TOKENS, ...CRM_BRANDING.tokens.light })).toEqual([]);
    expect(checkContrast({ ...DARK_TOKENS, ...CRM_BRANDING.tokens.dark })).toEqual([]);
    expect(LOGO_URI).toMatch(/^data:image\/svg\+xml,/);
  });
});

describe('studioModule', () => {
  it('matches package.json', () => {
    // The app bundles crm.data.rest (disabled by default) without depending on it.
    const { '@crm/data-rest': rest, ...bundled } = packageJson.dependencies;
    expect(rest).toBe('^0.1.0');
    expectDescriptorMatchesPackage(studioModule, { ...packageJson, dependencies: bundled });
  });
});

describe('studioOptions', () => {
  it('brands the platform as CRM Studio, with its own IndexedDB database and debug tools in development', () => {
    const options = studioOptions();
    expect(options.branding?.applicationName).toBe('Meridian CRM Studio');
    expect(options.storage).not.toBeInstanceOf(MemoryStorage);
    expect(options.debug).toBe(true);
    expect(options.catalogs).toEqual(['http://localhost:4311/catalog.json']);
  });

  it('boots the workbench with the Welcome document and the developer tools', async () => {
    const { storage, report } = await boot();
    expect(TestBed.inject(BRANDING).applicationName).toBe(APPLICATION_NAME);
    expect(TestBed.inject(StorageService)).toBe(storage);
    expect(report?.enabled).toEqual(
      expect.arrayContaining(['meridian.shell', 'meridian.windows.debug', 'crm.studio']),
    );
    expect(report?.diagnostics).toEqual([]);
    expect(TestBed.inject(WindowManager).isOpen('crm.welcome')).toBe(true);
  });

  it('shows the Welcome view, whose buttons run actions', async () => {
    await boot();
    const fixture = TestBed.createComponent(MainWindow);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('crm-welcome-view h1')?.textContent,
      ).toBe('Welcome to Meridian CRM Studio');
    }, PATIENT);
    const host = fixture.nativeElement as HTMLElement;
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('crm-welcome-view button')];
    expect(buttons.map((b) => b.textContent.trim())).toEqual([
      'Search for anything',
      'Run a command',
      'Keyboard shortcuts',
    ]);
    expect(host.querySelector('crm-welcome-view .keys')?.textContent).toBe('Ctrl+I');
    const perform = vi.spyOn(TestBed.inject(ActionService), 'perform');
    buttons[1]?.click();
    expect(perform).toHaveBeenCalledWith('meridian.shell.commandPalette');
    await vi.waitFor(() => {
      expect(TestBed.inject(ShellUi).isCommandPaletteOpen).toBe(true);
    }, PATIENT);
  });
});
