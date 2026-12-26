import { computed, inject, Injectable, InjectionToken, OnDestroy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createTestPlatform } from '@meridian/testing';
import { msg } from '../i18n/message';
import { capability } from '../lookup/lookup';
import { memoryStorage } from '../storage/memory-storage';
import { defineModule, ModuleContext, ModuleDescriptor } from './module-descriptor';
import { MODULE_CONTEXT } from './module-manager';

interface CustomerRepository {
  readonly source: string;
}
const CustomerRepository = capability<CustomerRepository>('crm.CustomerRepository');

function m(id: string, extra: Partial<ModuleDescriptor> = {}): ModuleDescriptor {
  return defineModule({ id, displayName: id, version: '1.0.0', ...extra });
}

describe('ModuleManager', () => {
  describe('startup', () => {
    it('enables default modules in dependency order and calls activate', async () => {
      const calls: string[] = [];
      const activate = (ctx: ModuleContext) => {
        calls.push(ctx.id);
      };
      const { modules } = await createTestPlatform({
        modules: [
          m('app', { dependencies: { lib: '^1.0.0' }, activate }),
          m('lib', { activation: 'autoload', activate }),
          m('off', { enabledByDefault: false, activate }),
        ],
      });

      expect(calls).toEqual(['lib', 'app']);
      expect(modules.enabled()).toEqual(['lib', 'app']);
      expect(modules.state('off')).toBe('installed');
      expect(modules.state('app')).toBe('enabled');
      expect(modules.state('ghost')).toBeNull();
    });

    it('describes every module with its state, reason and diagnostics', async () => {
      const { modules } = await createTestPlatform({
        modules: [
          m('app', { dependencies: { lib: '*' } }),
          m('lib', { activation: 'autoload' }),
          m('broken', { dependencies: { ghost: '*' } }),
        ],
      });
      const info = Object.fromEntries(modules.modules().map((i) => [i.id, i]));

      expect(info['app']?.reason).toBe('requested');
      expect(info['lib']?.reason).toBe('dependency');
      expect(info['broken']?.state).toBe('installed');
      expect(info['broken']?.reason).toBeNull();
      expect(info['broken']?.diagnostics[0]?.code).toBe('missing-dependency');
      expect(modules.diagnostics()).toHaveLength(1);
    });
  });

  describe('module injectors', () => {
    it('creates a contribution in the module that contributed its instance, whoever overrides it', async () => {
      const OWNER = new InjectionToken<string>('OWNER');
      const { modules, registry } = await createTestPlatform({
        modules: [
          m('lib', {
            providers: [{ provide: OWNER, useValue: 'lib' }],
            layer: {
              'Windows/Views': [{ id: 'view', position: 500, instance: () => 'view' }],
              Labels: [{ id: 'label' }],
            },
          }),
          m('app', {
            dependencies: { lib: '*' },
            providers: [{ provide: OWNER, useValue: 'app' }],
            layer: {
              'Windows/Views': [{ id: 'view', position: 100 }],
              Labels: [{ id: 'label', attrs: { label: 'Label' } }],
              Links: [{ id: 'link', ref: 'Windows/Views/view' }],
            },
          }),
        ],
      });
      const owner = (path: string) => {
        const entry = registry.entry(path);
        return entry && modules.injectorFor(entry).get(OWNER);
      };

      expect(registry.entry('Windows/Views/view')?.contributors).toEqual(['lib', 'app']);
      expect(owner('Windows/Views/view')).toBe('lib');
      expect(owner('Links/link')).toBe('lib');
      expect(owner('Labels/label')).toBe('app');
    });

    it('gives each module its own injector with its providers and context, destroyed on disable', async () => {
      const destroyed: string[] = [];
      @Injectable()
      class Counter implements OnDestroy {
        readonly context = inject(MODULE_CONTEXT);
        ngOnDestroy(): void {
          destroyed.push(this.context.id);
        }
      }
      const seen: { counter?: Counter } = {};
      const { modules } = await createTestPlatform({
        modules: [
          m('a', {
            providers: [Counter],
            activate: (ctx) => {
              seen.counter = ctx.injector.get(Counter);
            },
          }),
        ],
      });

      expect(seen.counter?.context).toBe(modules.context('a'));
      await modules.disable('a');
      expect(destroyed).toEqual(['a']);
      expect(modules.context('a')).toBeNull();
    });

    it('runs lifecycle hooks in the module injection context', async () => {
      const injected: { context?: ModuleContext } = {};
      await createTestPlatform({
        modules: [
          m('a', {
            activate: () => {
              injected.context = inject(MODULE_CONTEXT);
            },
          }),
        ],
      });
      expect(injected.context?.id).toBe('a');
    });

    it('does not share providers between module injectors', async () => {
      @Injectable()
      class Private {}
      const found: { value?: Private | null } = {};
      await createTestPlatform({
        modules: [
          m('owner', { providers: [Private] }),
          m('other', {
            activate: (ctx) => {
              found.value = ctx.injector.get(Private, null);
            },
          }),
        ],
      });
      expect(found.value).toBeNull();
    });
  });

  describe('runtime enable and disable', () => {
    it('updates services, registry and messages live', async () => {
      const feature = m('feature', {
        enabledByDefault: false,
        services: [{ token: CustomerRepository, useValue: { source: 'feature' } }],
        layer: { 'Menu/File': [{ id: 'export', position: 100 }] },
        messages: { en: () => ({ 'feature.title': 'Feature' }) },
      });
      const { modules, lookup, registry, i18n } = await createTestPlatform({ modules: [feature] });
      const repo = lookup.result(CustomerRepository).first;
      const menu = computed(() =>
        registry
          .folder('Menu/File')
          .entries()
          .map((e) => e.id),
      );
      const title = i18n.text(msg('feature.title'));

      expect([repo(), menu(), title()]).toEqual([null, [], 'feature.title']);

      await modules.enable('feature');
      expect([repo()?.source, menu(), title()]).toEqual(['feature', ['export'], 'Feature']);

      await modules.disable('feature');
      expect([repo(), menu(), title()]).toEqual([null, [], 'feature.title']);
    });

    it('live-swaps a service through supersedes', async () => {
      const memory = m('crm.data.memory', {
        services: [
          {
            id: 'crm.data.memory.repository',
            token: CustomerRepository,
            useValue: { source: 'memory' },
          },
        ],
      });
      const rest = m('crm.data.rest', {
        enabledByDefault: false,
        services: [
          {
            token: CustomerRepository,
            useValue: { source: 'rest' },
            supersedes: ['crm.data.memory.repository'],
          },
        ],
      });
      const { modules, lookup } = await createTestPlatform({ modules: [memory, rest] });
      const repository = lookup.result(CustomerRepository).first;

      expect(repository()?.source).toBe('memory');
      await modules.enable('crm.data.rest');
      expect(repository()?.source).toBe('rest');
      expect(lookup.lookupAll(CustomerRepository)).toHaveLength(1);
      await modules.disable('crm.data.rest');
      expect(repository()?.source).toBe('memory');
    });

    it('enables what a module needs, and disables what depends on a disabled module', async () => {
      const { modules } = await createTestPlatform({
        modules: [
          m('base', { enabledByDefault: false }),
          m('lib', { activation: 'autoload', dependencies: { base: '*' } }),
          m('app', { enabledByDefault: false, dependencies: { lib: '*' } }),
          m('other'),
        ],
      });
      expect(modules.enabled()).toEqual(['other']);

      const enabled = await modules.enable('app');
      expect(enabled.toEnable).toEqual(['base', 'lib', 'app']);
      expect(modules.enabled()).toEqual(['other', 'base', 'lib', 'app']);

      const disabled = await modules.disable('base');
      expect(disabled.toDisable).toEqual(['app', 'lib', 'base']);
      expect(modules.enabled()).toEqual(['other']);
    });

    it('enables and disables eager modules with their dependencies', async () => {
      const { modules } = await createTestPlatform({
        modules: [
          m('crm.navigator'),
          m('crm.reports', { enabledByDefault: false }),
          m('crm.reports.navigatorbridge', {
            activation: 'eager',
            dependencies: { 'crm.navigator': '*', 'crm.reports': '*' },
          }),
        ],
      });
      expect(modules.isEnabled('crm.reports.navigatorbridge')).toBe(false);
      await modules.enable('crm.reports');
      expect(modules.isEnabled('crm.reports.navigatorbridge')).toBe(true);
      await modules.disable('crm.navigator');
      expect(modules.isEnabled('crm.reports.navigatorbridge')).toBe(false);
      expect(modules.isEnabled('crm.reports')).toBe(true);
    });

    it('previews a change without applying it', async () => {
      const { modules } = await createTestPlatform({
        modules: [
          m('a', { enabledByDefault: false, dependencies: { b: '*' } }),
          m('b', { enabledByDefault: false }),
        ],
      });
      const plan = modules.plan({ enable: ['a'] });
      expect(plan.toEnable).toEqual(['b', 'a']);
      expect(modules.enabled()).toEqual([]);
    });

    it('serialises concurrent changes', async () => {
      const order: string[] = [];
      const slow = (id: string) => async () => {
        order.push(`start ${id}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        order.push(`end ${id}`);
      };
      const { modules } = await createTestPlatform({
        modules: [
          m('a', { enabledByDefault: false, activate: slow('a') }),
          m('b', { enabledByDefault: false, activate: slow('b') }),
        ],
      });
      await Promise.all([modules.enable('a'), modules.enable('b')]);
      expect(order).toEqual(['start a', 'end a', 'start b', 'end b']);
    });

    it('calls deactivate, last enabled first, and survives a failing deactivate', async () => {
      const calls: string[] = [];
      const { modules, log } = await createTestPlatform({
        modules: [
          m('a', { deactivate: () => void calls.push('a') }),
          m('b', {
            dependencies: { a: '*' },
            deactivate: () => {
              calls.push('b');
              throw new Error('boom');
            },
          }),
        ],
      });
      await modules.disable('a');
      expect(calls).toEqual(['b', 'a']);
      expect(modules.enabled()).toEqual([]);
      expect(log.records().some((r) => r.message === 'Module "b" failed to stop cleanly.')).toBe(
        true,
      );
    });
  });

  describe('failures', () => {
    it('rolls back a module whose activate throws, and does not enable its dependents', async () => {
      const { modules, lookup, registry, report } = await createTestPlatform({
        modules: [
          m('bad', {
            services: [{ token: CustomerRepository, useValue: { source: 'bad' } }],
            layer: { Menu: [{ id: 'bad' }] },
            activate: () => {
              throw new Error('no database');
            },
          }),
          m('dependent', { dependencies: { bad: '*' } }),
          m('fine'),
        ],
      });

      expect(modules.enabled()).toEqual(['fine']);
      expect(modules.state('bad')).toBe('failed');
      expect(modules.state('dependent')).toBe('failed');
      expect(report?.failed).toEqual(['bad', 'dependent']);
      expect(lookup.lookup(CustomerRepository)).toBeNull();
      expect(registry.folder('Menu').entries()).toEqual([]);
      expect(modules.diagnostics().map((d) => d.message)).toEqual([
        'Module "bad" failed to start: no database',
        'Module "dependent" was not enabled because its dependency "bad" failed to start.',
      ]);
    });

    it('retries a failed module on the next change', async () => {
      let fail = true;
      const { modules } = await createTestPlatform({
        modules: [
          m('flaky', {
            activate: () => {
              if (fail) throw new Error('flaky');
            },
          }),
        ],
      });
      expect(modules.state('flaky')).toBe('failed');
      fail = false;
      await modules.refresh();
      expect(modules.state('flaky')).toBe('enabled');
    });

    it('reports non-Error failures', async () => {
      const { modules } = await createTestPlatform({
        modules: [
          m('odd', {
            activate: () => {
              // eslint-disable-next-line @typescript-eslint/only-throw-error -- testing a non-Error throw
              throw 'just a string';
            },
          }),
        ],
      });
      expect(modules.diagnostics()[0]?.message).toBe('Module "odd" failed to start: just a string');
    });
  });

  describe('disable guards', () => {
    it('can veto disabling', async () => {
      const { modules } = await createTestPlatform({ modules: [m('a')] });
      const asked: (readonly string[])[] = [];
      const remove = modules.addDisableGuard((ids) => {
        asked.push(ids);
        return false;
      });

      const result = await modules.disable('a');
      expect(result.applied).toBe(false);
      expect(asked).toEqual([['a']]);
      expect(modules.isEnabled('a')).toBe(true);

      remove();
      expect((await modules.disable('a')).applied).toBe(true);
    });

    it('is not asked when nothing is disabled', async () => {
      const { modules } = await createTestPlatform({
        modules: [m('a', { enabledByDefault: false })],
      });
      const guard = vi.fn(() => false);
      modules.addDisableGuard(guard);
      await modules.enable('a');
      expect(guard).not.toHaveBeenCalled();
    });
  });

  describe("persisting the user's choices", () => {
    it('remembers enabled and disabled modules across restarts', async () => {
      const storage = memoryStorage();
      const known = [m('default-on'), m('default-off', { enabledByDefault: false })];
      const first = await createTestPlatform({ storage, modules: known });
      await first.modules.enable('default-off');
      await first.modules.disable('default-on');

      simulateReload();
      const second = await createTestPlatform({ storage, modules: known });
      expect(second.modules.enabled()).toEqual(['default-off']);
    });

    it('does not persist when asked not to, and ignores malformed stored choices', async () => {
      const storage = memoryStorage();
      await storage.set('meridian.modules', 'overrides', { enabled: 'nonsense' });
      const { modules } = await createTestPlatform({
        storage,
        modules: [m('a'), m('b', { enabledByDefault: false })],
      });
      expect(modules.enabled()).toEqual(['a']);
      await modules.apply({ enable: ['b'] }, { persist: false });
      expect(await storage.get('meridian.modules', 'overrides')).toEqual({ enabled: 'nonsense' });
    });

    it('re-enables a module the user disabled once they enable it again', async () => {
      const { modules } = await createTestPlatform({ modules: [m('a')] });
      await modules.disable('a');
      await modules.enable('a');
      expect(modules.requested().has('a')).toBe(true);
    });
  });

  describe('install and uninstall', () => {
    it('installs modules at runtime and enables them on refresh', async () => {
      const { modules } = await createTestPlatform();
      modules.install(m('plugin'));
      expect(modules.state('plugin')).toBe('installed');
      await modules.refresh();
      expect(modules.isEnabled('plugin')).toBe(true);
    });

    it('refuses to replace an enabled module', async () => {
      const { modules } = await createTestPlatform({ modules: [m('a')] });
      expect(() => {
        modules.install(m('a', { version: '2.0.0' }));
      }).toThrow('Module "a" is enabled. Disable it before installing another version.');
    });

    it('replaces a disabled module with a new version', async () => {
      const { modules } = await createTestPlatform({
        modules: [m('a', { enabledByDefault: false })],
      });
      modules.install(m('a', { version: '2.0.0', enabledByDefault: false }));
      expect(modules.descriptor('a')?.version).toBe('2.0.0');
      expect(modules.modules()).toHaveLength(1);
    });

    it('disables and removes modules on uninstall', async () => {
      const { modules } = await createTestPlatform({
        modules: [m('a'), m('b', { dependencies: { a: '*' } })],
      });
      await modules.uninstall('a');
      expect(modules.descriptor('a')).toBeNull();
      expect(modules.enabled()).toEqual([]);
    });

    it('keeps modules installed when uninstalling is vetoed', async () => {
      const { modules } = await createTestPlatform({ modules: [m('a')] });
      modules.addDisableGuard(() => false);
      await modules.uninstall('a');
      expect(modules.descriptor('a')).not.toBeNull();
    });
  });

  describe('onShowing, canExit and shutdown', () => {
    it('calls onShowing once the main window shows, and right after activate afterwards', async () => {
      const calls: string[] = [];
      const onShowing = (ctx: ModuleContext) => {
        calls.push(ctx.id);
      };
      const { modules, platform } = await createTestPlatform({
        modules: [
          m('early', { onShowing }),
          m('late', { enabledByDefault: false, onShowing }),
          m('throws', {
            onShowing: () => {
              throw new Error('x');
            },
          }),
        ],
      });
      expect(calls).toEqual([]);
      platform.markShowing();
      platform.markShowing();
      expect(calls).toEqual(['early']);
      await modules.enable('late');
      expect(calls).toEqual(['early', 'late']);
    });

    it('asks canExit, last enabled first, and stops at the first veto', async () => {
      const asked: string[] = [];
      const canExit = (answer: boolean) => (ctx: ModuleContext) => {
        asked.push(ctx.id);
        return answer;
      };
      const { modules } = await createTestPlatform({
        modules: [
          m('first', { canExit: canExit(true) }),
          m('second', { canExit: canExit(false) }),
          m('third', { canExit: canExit(true) }),
        ],
      });
      expect(await modules.canExit()).toBe(false);
      expect(asked).toEqual(['third', 'second']);
    });

    it('ignores a failing canExit', async () => {
      const { modules } = await createTestPlatform({
        modules: [m('a', { canExit: () => Promise.reject(new Error('broken')) })],
      });
      expect(await modules.canExit()).toBe(true);
    });

    it('shuts everything down without changing the user choices', async () => {
      const { modules } = await createTestPlatform({ modules: [m('a'), m('b')] });
      await modules.shutdown();
      expect(modules.enabled()).toEqual([]);
      expect([...modules.requested()]).toEqual(['a', 'b']);
    });
  });

  it('gives modules their logger, preferences, lookup and messages', async () => {
    const captured: { context?: ModuleContext } = {};
    const { lookup } = await createTestPlatform({
      modules: [
        m('a', {
          messages: { en: () => Promise.resolve({ default: { 'a.hello': 'Hello {name}' } }) },
          activate: (ctx) => {
            captured.context = ctx;
          },
        }),
      ],
    });
    const ctx = captured.context;
    if (!ctx) throw new Error('activate was not called');
    expect(ctx.logger.source).toBe('a');
    expect(ctx.preferences.namespace).toBe('a');
    expect(ctx.lookup).toBe(lookup);
    expect(ctx.messages().format('a.hello', { name: 'Ada' })).toBe('Hello Ada');
    expect(ctx.messages().text('a.hello', { name: 'Bo' })()).toBe('Hello Bo');
  });
});

/** Each createTestPlatform needs a fresh TestBed; resetting it mimics a page reload. */
function simulateReload(): void {
  TestBed.resetTestingModule();
}
