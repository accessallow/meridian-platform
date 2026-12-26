import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { actionsModule, ActionService, provideMeridianActions } from '@meridian/actions';
import {
  coreModule,
  defineModule,
  DefaultLookup,
  memoryStorage,
  ModuleDescriptor,
  ModuleManager,
  PLUGIN_CATALOGS,
  StartupTask,
  StorageService,
} from '@meridian/core';
import { DialogDisplayer, dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, registerViews, windowsModule, Workspace } from '@meridian/windows';
import { integrityOf, matchesIntegrity, PluginEntry, readCatalogue } from './catalog';
import { installWizard } from './install-wizard';
import {
  federationImporter,
  FederationPluginLoader,
  isModuleDescriptor,
  PLUGIN_LOADER,
  PluginLoader,
} from './loader';
import { CATALOGUE_FETCH, PluginService } from './plugin-service';
import { pluginsAction, pluginsModule } from './plugins-module';

const CATALOGUE = 'http://plugins.test/catalog.json';
const encoder = new TextEncoder();

@Component({
  selector: 'mp-test-plugin-view',
  template: '<p class="plugin-view">From a plugin</p>',
})
class PluginView {}

function descriptor(id: string, version: string, dependencies: Record<string, string> = {}) {
  return defineModule({
    id,
    displayName: id,
    version,
    dependencies,
    layer: registerViews({
      id: `${id}.view`,
      component: () => PluginView,
      mode: 'editor',
      displayName: id,
    }),
  });
}

function entry(id: string, version: string, extra: Partial<PluginEntry> = {}) {
  return {
    id,
    version,
    displayName: `Plugin ${id}`,
    description: `The ${id} plugin.`,
    licence: { name: 'MIT', text: 'Do what you like.' },
    dependencies: {},
    remoteEntry: `/${id}/remoteEntry.json`,
    exposedModule: './plugin',
    integrity: 'sha384-AAAA',
    ...extra,
  };
}

/** A loader that returns registered descriptors, or fails for ids in `failing`. */
class FakeLoader implements PluginLoader {
  readonly loaded: string[] = [];
  readonly failing = new Set<string>();
  /** Integrity hashes that no longer fit the files. */
  readonly stale = new Set<string>();
  readonly modules = new Map<string, ModuleDescriptor>();

  load(plugin: PluginEntry): Promise<ModuleDescriptor> {
    this.loaded.push(`${plugin.id}@${plugin.version}`);
    const module = this.modules.get(`${plugin.id}@${plugin.version}`);
    if (this.failing.has(plugin.id) || this.stale.has(plugin.integrity) || !module) {
      return Promise.reject(new Error(`No ${plugin.id}`));
    }
    return Promise.resolve(module);
  }
}

async function settle(fixture?: ComponentFixture<unknown>) {
  await new Promise((resolve) => setTimeout(resolve));
  if (fixture) await fixture.whenStable();
  else TestBed.tick();
}

async function until<T>(find: () => T | null | undefined, fixture?: ComponentFixture<unknown>) {
  for (let i = 0; i < 40; i++) {
    const found = find();
    if (found) return found;
    await settle(fixture);
  }
  throw new Error('Never appeared.');
}

describe('catalogue', () => {
  it('reads valid entries and explains the skipped ones', () => {
    const result = readCatalogue(
      {
        plugins: [
          entry('good.one', '1.0.0', {
            provider: 'Acme',
            dependencies: { 'meridian.core': '^0.1.0', bad: 3 } as never,
          }),
          entry('Bad id!', '1.0.0'),
          entry('no.version', 'one'),
          entry('no.hash', '1.0.0', { integrity: 'md5-x' }),
          { ...entry('no.remote', '1.0.0'), remoteEntry: undefined },
          entry('elsewhere', '1.0.0', { remoteEntry: 'https://evil.test/remoteEntry.json' }),
          entry('broken.url', '1.0.0', { remoteEntry: 'http://[::1' }),
          null,
        ],
      },
      CATALOGUE,
    );
    expect(result.entries.map((e) => e.id)).toEqual(['good.one']);
    const [good] = result.entries;
    expect(good?.remoteEntry).toBe('http://plugins.test/good.one/remoteEntry.json');
    expect(good?.dependencies).toEqual({ 'meridian.core': '^0.1.0' });
    expect(good?.provider).toBe('Acme');
    expect(good?.catalogue).toBe(CATALOGUE);
    expect(result.problems).toHaveLength(7);
    expect(result.problems.join('\n')).toContain("not on the catalogue's origin");
    expect(readCatalogue({}, CATALOGUE).problems).toEqual([`${CATALOGUE} has no "plugins" list.`]);
    const minimal = readCatalogue(
      {
        plugins: [
          {
            ...entry('min.one', '1.0.0'),
            licence: undefined,
            exposedModule: undefined,
            dependencies: 'x',
          },
        ],
      },
      CATALOGUE,
    ).entries[0];
    expect(minimal?.licence.name).toBe('Unknown');
    expect(minimal?.exposedModule).toBe('./plugin');
    expect(minimal?.dependencies).toEqual({});
  });

  it('computes and checks subresource integrity', async () => {
    const bytes = encoder.encode('{"name":"remote"}').buffer;
    const sri = await integrityOf(bytes, 'sha384');
    expect(sri).toMatch(/^sha384-[A-Za-z0-9+/]+=*$/);
    expect(await matchesIntegrity(bytes, sri)).toBe(true);
    expect(await matchesIntegrity(bytes, await integrityOf(bytes, 'sha256'))).toBe(true);
    expect(await matchesIntegrity(bytes, 'sha512-wrong')).toBe(false);
    expect(await matchesIntegrity(bytes, 'nonsense')).toBe(false);
  });
});

describe('FederationPluginLoader', () => {
  const manifest = encoder.encode('{"name":"crm-reports"}').buffer;

  it('verifies the remote entry, imports the exposed module and checks the descriptor', async () => {
    const integrity = await integrityOf(manifest, 'sha384');
    const plugin = { ...entry('crm.reports', '1.0.0'), integrity, catalogue: CATALOGUE };
    const imported: string[] = [];
    const loader = new FederationPluginLoader(
      (target, name) => {
        imported.push(`${name} ${target.exposedModule}`);
        return Promise.resolve({ plugin: descriptor('crm.reports', '1.0.0') });
      },
      () => Promise.resolve(manifest),
    );
    expect((await loader.load(plugin)).id).toBe('crm.reports');
    expect(imported).toEqual(['crm-reports ./plugin']);

    const wrongVersion = new FederationPluginLoader(
      () => Promise.resolve({ default: descriptor('crm.reports', '2.0.0') }),
      () => Promise.resolve(manifest),
    );
    await expect(wrongVersion.load(plugin)).rejects.toThrow('loaded module crm.reports 2.0.0');
    const nothing = new FederationPluginLoader(
      () => Promise.resolve({}),
      () => Promise.resolve(manifest),
    );
    await expect(nothing.load(plugin)).rejects.toThrow('does not export a module descriptor');
    const tampered = new FederationPluginLoader(undefined, () =>
      Promise.resolve(encoder.encode('{"name":"evil"}').buffer),
    );
    await expect(tampered.load(plugin)).rejects.toThrow('does not match its integrity hash');
    const nameless = encoder.encode('{}').buffer;
    const noName = new FederationPluginLoader(undefined, () => Promise.resolve(nameless));
    await expect(
      noName.load({ ...plugin, integrity: await integrityOf(nameless, 'sha384') }),
    ).rejects.toThrow('has no name');
    expect(isModuleDescriptor(null)).toBe(false);
    await expect(
      new FederationPluginLoader(undefined, () => Promise.resolve(manifest)).load(plugin),
    ).rejects.toThrow('no federation runtime');
  });

  it('imports through the host federation runtime', async () => {
    const calls: string[] = [];
    const importer = federationImporter({
      initRemoteEntry: (url, remote) => {
        calls.push(`init ${url} ${remote?.name ?? ''}`);
        return Promise.resolve({
          loadRemoteModule: (name, exposed) => {
            calls.push(`load ${name} ${exposed}`);
            return Promise.resolve({ plugin: 1 });
          },
        });
      },
    });
    const plugin = {
      ...entry('x.y', '1.0.0'),
      remoteEntry: 'http://p/x.json',
      catalogue: CATALOGUE,
    };
    expect(await importer(plugin, 'xy')).toEqual({ plugin: 1 });
    expect(calls).toEqual(['init http://p/x.json xy', 'load xy ./plugin']);
  });
});

describe('PluginService', () => {
  let loader: FakeLoader;
  let catalogue: { plugins: unknown[] };
  let storage: StorageService;

  async function boot(fetchFails = false, refresh = true) {
    TestBed.resetTestingModule();
    const test = await createTestPlatform({
      storage,
      modules: [
        coreModule,
        uiModule,
        actionsModule,
        windowsModule,
        dialogsModule,
        pluginsModule,
        descriptor('host.base', '1.0.0'),
      ],
      providers: [
        provideMeridianActions({ isMac: false }),
        provideMeridianWindows(),
        { provide: PLUGIN_CATALOGS, useValue: [CATALOGUE, 'http://broken.test/catalog.json'] },
        { provide: PLUGIN_LOADER, useValue: loader },
        {
          provide: CATALOGUE_FETCH,
          useValue: (url: string) =>
            fetchFails || url.includes('broken')
              ? Promise.reject(new Error('offline'))
              : Promise.resolve(catalogue),
        },
      ],
    });
    const service = test.inject(PluginService);
    if (refresh) await service.refresh();
    return { test, service, modules: test.inject(ModuleManager) };
  }

  beforeEach(() => {
    storage = memoryStorage();
    loader = new FakeLoader();
    loader.modules.set('a.lib@1.0.0', descriptor('a.lib', '1.0.0'));
    loader.modules.set(
      'a.app@1.0.0',
      descriptor('a.app', '1.0.0', { 'a.lib': '^1.0.0', 'host.base': '^1.0.0' }),
    );
    loader.modules.set('a.app@1.1.0', descriptor('a.app', '1.1.0', { 'a.lib': '^1.0.0' }));
    catalogue = {
      plugins: [
        entry('a.lib', '1.0.0'),
        entry('a.app', '1.0.0', { dependencies: { 'a.lib': '^1.0.0', 'host.base': '^1.0.0' } }),
        entry('needs.missing', '1.0.0', { dependencies: { 'not.there': '^1.0.0' } }),
        entry('needs.newer', '1.0.0', { dependencies: { 'host.base': '^2.0.0' } }),
        entry('needs.newer.lib', '1.0.0', { dependencies: { 'a.lib': '^3.0.0' } }),
        entry('cycle.a', '1.0.0', { dependencies: { 'cycle.b': '^1.0.0' } }),
        entry('cycle.b', '1.0.0', { dependencies: { 'cycle.a': '^1.0.0' } }),
      ],
    };
  });

  it('reads the allow-listed catalogues and plans installs with their dependencies', async () => {
    const { service } = await boot();
    expect(service.catalogues).toEqual([CATALOGUE, 'http://broken.test/catalog.json']);
    expect(service.problems()).toEqual(['http://broken.test/catalog.json: offline']);
    expect(service.loading()).toBe(false);
    expect(service.available().map((e) => e.id)).toContain('a.app');
    const plan = service.plan('a.app');
    expect(plan.plugins.map((p) => p.id)).toEqual(['a.lib', 'a.app']);
    expect(plan.problems).toEqual([]);
    expect(service.plan('needs.missing').problems).toEqual([
      'needs.missing needs not.there ^1.0.0, which is not available.',
    ]);
    expect(service.plan('needs.newer').problems[0]).toContain('host.base 1.0.0 is installed');
    expect(service.plan('needs.newer.lib').problems[0]).toContain('the catalogue has 1.0.0');
    expect(service.plan('cycle.a').problems[0]).toContain('Circular dependency');
    expect(service.plan('nope').problems).toEqual(['nope is not in any catalogue.']);
    await expect(service.install('needs.missing')).rejects.toThrow('not.there');
  });

  it('installs, disables, enables, updates and uninstalls, and restores at startup', async () => {
    const { service, modules } = await boot();
    const progress: string[] = [];
    await service.install('a.app', (message) => progress.push(message));
    expect(progress).toEqual([
      'Loading Plugin a.lib 1.0.0…',
      'Loading Plugin a.app 1.0.0…',
      'Enabling…',
    ]);
    expect(modules.isEnabled('a.app') && modules.isEnabled('a.lib')).toBe(true);
    expect(service.installed().map((p) => p.id)).toEqual(['a.lib', 'a.app']);
    expect(service.available().some((e) => e.id === 'a.app')).toBe(false);

    expect(await service.disable('a.lib')).toBe(true);
    expect(modules.isEnabled('a.app')).toBe(false);
    await service.enable('a.app');
    expect(modules.isEnabled('a.lib')).toBe(true);

    catalogue.plugins[1] = entry('a.app', '1.1.0', { dependencies: { 'a.lib': '^1.0.0' } });
    await service.refresh();
    expect(service.updates().map((e) => e.version)).toEqual(['1.1.0']);
    await service.update('a.app');
    expect(modules.descriptor('a.app')?.version).toBe('1.1.0');
    expect(modules.isEnabled('a.app')).toBe(true);
    expect(service.updates()).toEqual([]);
    await expect(service.update('not.listed')).rejects.toThrow('not in any catalogue');

    // A new session loads the installed plugins again.
    const second = await boot();
    expect(second.modules.isEnabled('a.app')).toBe(false);
    const tasks = second.test.inject(DefaultLookup).lookupAll(StartupTask);
    for (const task of tasks) await task.run();
    expect(second.modules.isEnabled('a.app')).toBe(true);
    expect(second.modules.descriptor('a.app')?.version).toBe('1.1.0');

    expect(await second.service.uninstall('a.app')).toBe(true);
    expect(second.modules.descriptor('a.app')).toBeNull();
    expect(second.service.installed().map((p) => p.id)).toEqual(['a.lib']);
  });

  it('reports plugins that fail to load at startup and keeps going', async () => {
    const { service } = await boot();
    await service.install('a.lib');
    const second = await boot(true);
    loader.failing.add('a.lib');
    await second.service.restore();
    expect(second.service.loadFailures().get('a.lib')).toBe('No a.lib');
    expect(
      second.test.log.records().some((r) => r.message.includes('Could not load the plugin a.lib')),
    ).toBe(true);
  });

  it('takes a plugin that was published anew from its catalogue', async () => {
    const { service } = await boot();
    await service.install('a.lib');
    // The same version, built again: the files at the old address have another hash now.
    catalogue = { plugins: [entry('a.lib', '1.0.0', { integrity: 'sha384-BBBB' })] };
    loader.stale.add('sha384-AAAA');
    const second = await boot(false, false);
    await second.service.restore();
    expect(second.service.loadFailures().size).toBe(0);
    expect(second.modules.isEnabled('a.lib')).toBe(true);
    expect(second.service.installed().map((p) => p.integrity)).toEqual(['sha384-BBBB']);
    // The new hash is remembered, so the next start needs no catalogue.
    loader.loaded.length = 0;
    const third = await boot(true);
    await third.service.restore();
    expect(third.modules.isEnabled('a.lib')).toBe(true);
    expect(loader.loaded).toEqual(['a.lib@1.0.0']);
  });

  it('fails an install whose activation fails', async () => {
    loader.modules.set(
      'a.lib@1.0.0',
      defineModule({
        id: 'a.lib',
        displayName: 'a.lib',
        version: '1.0.0',
        activate: () => {
          throw new Error('boom');
        },
      }),
    );
    const { service } = await boot();
    await expect(service.install('a.lib')).rejects.toThrow('Could not enable a.lib.');
  });

  it('runs the Plugin Manager and the install wizard', async () => {
    const { test, service, modules } = await boot();
    const fixture = TestBed.createComponent(Workspace);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await test.inject(ActionService).perform(pluginsAction);
    const manager = await until(() => document.querySelector('mp-plugin-manager'), fixture);
    const rows = () => [...manager.querySelectorAll('tbody tr')];
    await until(() => (rows().length > 1 ? rows() : null), fixture);
    expect(manager.textContent).toContain('Catalogue problems (1)');
    const buttonIn = (root: Element, label: string) => {
      const found = [...root.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent.trim() === label,
      );
      if (!found) throw new Error(`No ${label}`);
      return found;
    };
    const row = (name: string) => {
      const found = rows().find((r) => r.textContent.includes(name));
      if (!found) throw new Error(`No row ${name}`);
      return found;
    };
    buttonIn(row('Plugin a.app'), 'Install').click();
    const wizard = await until(() => document.querySelector('mp-wizard-frame'), fixture);
    await until(() => (wizard.textContent.includes('Plugin a.lib') ? true : null), fixture);
    buttonIn(wizard, 'Next').click();
    await until(() => wizard.querySelector('mp-licence-panel input'), fixture);
    expect(wizard.textContent).toContain('Do what you like.');
    expect(buttonIn(wizard, 'Finish').disabled).toBe(true);
    wizard.querySelector<HTMLInputElement>('mp-licence-panel input')?.click();
    await settle(fixture);
    buttonIn(wizard, 'Finish').click();
    await until(() => (modules.isEnabled('a.app') ? true : null), fixture);

    const tab = (name: string) => {
      const found = [...manager.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) =>
        b.textContent.trim().startsWith(`${name} (`),
      );
      if (!found) throw new Error(`No tab ${name}`);
      return found;
    };
    tab('Installed').click();
    await settle(fixture);
    expect(row('Plugin a.app').textContent).toContain('Enabled');
    buttonIn(row('Plugin a.app'), 'Disable').click();
    await until(
      () => (row('Plugin a.app').textContent.includes('Disabled') ? true : null),
      fixture,
    );
    buttonIn(row('Plugin a.app'), 'Enable').click();
    await until(() => (row('Plugin a.app').textContent.includes('Enabled') ? true : null), fixture);

    catalogue.plugins[1] = entry('a.app', '1.1.0', { dependencies: { 'a.lib': '^1.0.0' } });
    buttonIn(manager, '').click();
    await until(() => (service.updates().length ? true : null), fixture);
    tab('Updates').click();
    await settle(fixture);
    expect(row('Plugin a.app').textContent).toContain('1.0.0 → 1.1.0');
    buttonIn(row('Plugin a.app'), 'Update').click();
    await until(() => (modules.descriptor('a.app')?.version === '1.1.0' ? true : null), fixture);
    await settle(fixture);
    expect(manager.textContent).toContain('Every plugin is up to date.');

    tab('Installed').click();
    await settle(fixture);
    buttonIn(row('Plugin a.app'), 'Uninstall').click();
    const confirm = await until(() => document.querySelector('[role="alertdialog"]'), fixture);
    buttonIn(confirm, 'Yes').click();
    await until(() => (modules.descriptor('a.app') ? null : true), fixture);

    loader.failing.add('a.lib');
    catalogue.plugins[0] = entry('a.lib', '2.0.0');
    await service.refresh();
    tab('Updates').click();
    await settle(fixture);
    buttonIn(row('Plugin a.lib'), 'Update').click();
    await until(() => manager.querySelector('[role="alert"]'), fixture);
    expect(manager.querySelector('[role="alert"]')?.textContent).toContain('No a.lib');

    const blocked = installWizard(service, 'needs.missing');
    const running = TestBed.inject(DialogDisplayer).runWizard(blocked);
    const frame = await until(() => document.querySelectorAll('mp-wizard-frame')[0], fixture);
    await until(() => (frame.textContent.includes('cannot be installed') ? true : null), fixture);
    expect(buttonIn(frame, 'Next').disabled).toBe(true);
    buttonIn(frame, 'Cancel').click();
    expect(await running).toBeNull();
    fixture.destroy();
  });
});
