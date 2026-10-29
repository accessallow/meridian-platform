import { TestBed } from '@angular/core/testing';
import { MemoryStorage, memoryStorage, StorageService } from '@meridian/core';
import { BRANDING, provideMeridianShell, ShellStartup } from '@meridian/shell';
import { APPLICATION_NAME, studioOptions } from './studio';

describe('studioOptions', () => {
  it('brands the platform as CRM Studio and persists in its own IndexedDB database', () => {
    const options = studioOptions();
    expect(options.branding?.applicationName).toBe('Meridian CRM Studio');
    expect(options.storage).not.toBeInstanceOf(MemoryStorage);
    expect(options.catalogs).toEqual(['/plugins/catalog.json']);
  });

  it('boots the workbench', async () => {
    const storage = memoryStorage();
    TestBed.configureTestingModule({
      providers: [
        provideMeridianShell({ ...studioOptions(storage), unloadGuard: false, logSinks: [] }),
      ],
    });
    const report = await TestBed.inject(ShellStartup).start();
    expect(TestBed.inject(BRANDING).applicationName).toBe(APPLICATION_NAME);
    expect(TestBed.inject(StorageService)).toBe(storage);
    expect(report?.enabled).toContain('meridian.shell');
    expect(report?.diagnostics).toEqual([]);
  });
});
