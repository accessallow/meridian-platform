import { computed, ErrorHandler, inject, Injectable, signal } from '@angular/core';
import {
  AbstractLookup,
  coreModule,
  defineModule,
  InstanceContent,
  Lookup,
  MODULE_CONTEXT,
  ModuleDescriptor,
} from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  ActionDefinition,
  ActionEnvironment,
  defineAction,
  defineCallbackAction,
  registerActions,
} from './action';
import { ActionMap, GlobalActionMap } from './action-map';
import { ActionService } from './action-service';
import { actionsModule } from './actions-module';
import { provideMeridianActions } from './provide-actions';

class Customer {
  constructor(readonly name: string) {}
}

function actionModule(id: string, ...actions: ActionDefinition[]): ModuleDescriptor {
  return defineModule({
    id,
    displayName: id,
    version: '1.0.0',
    layer: registerActions(...actions),
  });
}

async function setup(...modules: ModuleDescriptor[]) {
  const errors: unknown[] = [];
  const test = await createTestPlatform({
    modules: [coreModule, uiModule, actionsModule, ...modules],
    providers: [
      provideMeridianActions({ isMac: false }),
      { provide: ErrorHandler, useValue: { handleError: (e: unknown) => errors.push(e) } },
    ],
  });
  const content = new InstanceContent();
  const view: Lookup = new AbstractLookup(content);
  test.globalContext.setActiveLookup(view);
  return { ...test, actions: test.inject(ActionService), content, errors };
}

describe('ActionService', () => {
  describe('context-aware enablement', () => {
    const perform = vi.fn();
    const one = defineAction({
      id: 't.one',
      category: 'Edit',
      displayName: 'One',
      context: { key: Customer },
      perform,
    });
    const many = defineAction({
      id: 't.many',
      category: 'Edit',
      displayName: 'Many',
      context: { key: Customer, cardinality: 'many' },
      perform,
    });
    const any = defineAction({
      id: 't.any',
      category: 'Edit',
      displayName: 'Any',
      context: { key: Customer, cardinality: 'any' },
      perform,
    });
    const always = defineAction({
      id: 't.always',
      category: 'Edit',
      displayName: 'Always',
      perform,
    });

    it('follows the number of matching objects in the global context', async () => {
      const { actions, content } = await setup(actionModule('t', one, many, any, always));
      const enabled = computed(() =>
        [one, many, any, always].map((a) => actions.state(a).enabled()),
      );

      expect(enabled()).toEqual([false, false, true, true]);
      content.set([new Customer('a')]);
      expect(enabled()).toEqual([true, true, true, true]);
      content.set([new Customer('a'), new Customer('b')]);
      expect(enabled()).toEqual([false, true, true, true]);
    });

    it('is narrowed by enabledWhen, and shows checked state for toggles', async () => {
      const vip = defineAction<Customer>({
        id: 't.vip',
        category: 'Edit',
        displayName: 'VIP',
        context: { key: Customer, cardinality: 'many' },
        enabledWhen: (customers) => customers.every((c) => c.name.startsWith('V')),
        checked: (customers) => customers.length > 1,
        perform: () => undefined,
      });
      const { actions, content } = await setup(actionModule('t', vip));
      const state = actions.state(vip);
      content.set([new Customer('Vera')]);
      expect([state.enabled(), state.checked()]).toEqual([true, false]);
      content.set([new Customer('Vera'), new Customer('Bob')]);
      expect([state.enabled(), state.checked()]).toEqual([false, true]);
      expect(actions.state(always).checked()).toBeNull();
    });

    it('treats a throwing predicate as false and logs it once', async () => {
      const broken = defineAction({
        id: 't.broken',
        category: 'Edit',
        displayName: 'Broken',
        enabledWhen: () => {
          throw new Error('bug');
        },
        perform: () => undefined,
      });
      const { actions, log } = await setup(actionModule('t', broken));
      expect(actions.state(broken).enabled()).toBe(false);
      expect(
        log
          .records()
          .filter((r) => r.message === 'The enabledWhen check of action "t.broken" failed.'),
      ).toHaveLength(1);
    });
  });

  describe('performing', () => {
    it('passes the context and environment, in the contributing module injection context', async () => {
      @Injectable()
      class Exporter {
        readonly module = inject(MODULE_CONTEXT).id;
      }
      const seen: { context?: readonly Customer[]; module?: string; logger?: string } = {};
      const exportAction = defineAction<Customer>({
        id: 't.export',
        category: 'Tools',
        displayName: 'Export',
        context: { key: Customer, cardinality: 'many' },
        perform: (context, env) => {
          seen.context = context;
          seen.module = inject(Exporter).module;
          seen.logger = env.logger.source;
        },
      });
      const { actions, content } = await setup(
        defineModule({
          id: 'crm.export',
          displayName: 'x',
          version: '1.0.0',
          providers: [Exporter],
          layer: registerActions(exportAction),
        }),
      );
      const acme = new Customer('Acme');
      content.set([acme]);

      expect(await actions.perform('t.export')).toBe(true);
      expect(seen).toEqual({ context: [acme], module: 'crm.export', logger: 't.export' });
    });

    it('does nothing for disabled or unknown actions', async () => {
      const perform = vi.fn();
      const needsOne = defineAction({
        id: 't.one',
        category: 'Edit',
        displayName: 'One',
        context: { key: Customer },
        perform,
      });
      const { actions, log } = await setup(actionModule('t', needsOne));
      expect(await actions.perform(needsOne)).toBe(false);
      expect(await actions.perform('t.nope')).toBe(false);
      expect(perform).not.toHaveBeenCalled();
      expect(log.records().some((r) => r.message === 'There is no action "t.nope".')).toBe(true);
    });

    it('performs actions that are not registered in the root injector', async () => {
      const perform = vi.fn<(context: readonly unknown[], env: ActionEnvironment) => void>();
      const loose = defineAction({
        id: 't.loose',
        category: 'Edit',
        displayName: 'Loose',
        perform,
      });
      const { actions } = await setup();
      expect(await actions.perform(loose)).toBe(true);
      expect(perform.mock.calls[0]?.[0]).toEqual([]);
      expect(perform.mock.calls[0]?.[1].logger.source).toBe('t.loose');
    });

    it('reports failures to the ErrorHandler, including async ones', async () => {
      const failing = defineAction({
        id: 't.fail',
        category: 'Edit',
        displayName: 'Fail',
        perform: () => Promise.reject(new Error('disk full')),
      });
      const { actions, errors } = await setup(actionModule('t', failing));
      expect(await actions.perform(failing)).toBe(false);
      expect(errors).toEqual([new Error('disk full')]);
    });

    it('loads heavy code lazily inside perform', async () => {
      let loaded = false;
      const lazy = defineAction({
        id: 't.lazy',
        category: 'Edit',
        displayName: 'Lazy',
        perform: async () => {
          const module = await Promise.resolve({ run: () => (loaded = true) });
          module.run();
        },
      });
      const { actions } = await setup(actionModule('t', lazy));
      expect(loaded).toBe(false);
      await actions.perform(lazy);
      expect(loaded).toBe(true);
    });
  });

  describe('callback actions', () => {
    const copy = defineCallbackAction({
      id: 't.copy',
      key: 'copy',
      category: 'Edit',
      displayName: 'Copy',
    });

    it('are enabled while the active view or the global map handles their key', async () => {
      const { actions, content, inject: get } = await setup(actionModule('t', copy));
      const enabled = actions.state(copy).enabled;
      expect(enabled()).toBe(false);

      const viewMap = new ActionMap();
      content.add(viewMap);
      const performed: string[] = [];
      const remove = viewMap.set('copy', { perform: () => void performed.push('view') });
      expect(enabled()).toBe(true);
      expect(await actions.perform(copy)).toBe(true);

      remove();
      expect(enabled()).toBe(false);
      get(GlobalActionMap).set('copy', { perform: () => void performed.push('global') });
      expect(enabled()).toBe(true);
      await actions.perform(copy);

      viewMap.set('copy', { perform: () => void performed.push('view again') });
      await actions.perform(copy);
      expect(performed).toEqual(['view', 'global', 'view again']);
    });

    it('follow the handler own enabled state and the active view', async () => {
      const { actions, content, globalContext } = await setup(actionModule('t', copy));
      const viewMap = new ActionMap();
      content.add(viewMap);
      const canCopy = signal(false);
      viewMap.set('copy', { perform: () => undefined, enabled: () => canCopy() });
      expect(actions.state(copy).enabled()).toBe(false);
      canCopy.set(true);
      expect(actions.state(copy).enabled()).toBe(true);
      globalContext.setActiveLookup(null);
      expect(actions.state(copy).enabled()).toBe(false);
    });
  });

  describe('the registry', () => {
    it('lists registered actions and finds them by id, following module changes', async () => {
      const a = defineCallbackAction({ id: 't.a', key: 'a', category: 'Edit', displayName: 'A' });
      const b = defineCallbackAction({ id: 't.b', key: 'b', category: 'View', displayName: 'B' });
      const extra = defineModule({ ...actionModule('t.extra', b), enabledByDefault: false });
      const { actions, modules } = await setup(actionModule('t', a), extra);

      expect(actions.find('t.a')?.action).toBe(a);
      expect(actions.find('t.b')).toBeNull();
      await modules.enable('t.extra');
      expect(actions.find('t.b')?.entry.path).toBe('Actions/View/t.b');
      expect(actions.actions().map((r) => r.action.id)).toContain('meridian.copy');
    });

    it('loads action definitions contributed asynchronously', async () => {
      const late = defineCallbackAction({
        id: 't.late',
        key: 'late',
        category: 'Edit',
        displayName: 'Late',
      });
      const module = defineModule({
        id: 't',
        displayName: 't',
        version: '1.0.0',
        layer: {
          'Actions/Edit': [
            { id: 't.late', instance: () => Promise.resolve(late) },
            { id: 't.data', attrs: {} },
            { id: 't.junk', instance: () => 42 },
          ],
        },
      });
      const { actions } = await setup(module);
      expect(actions.find('t.late')).toBeNull();
      await vi.waitFor(() => {
        expect(actions.find('t.late')?.action).toBe(late);
      });
      expect(actions.find('t.junk')).toBeNull();
    });

    it('caches state per action and formats labels', async () => {
      const labelled = defineCallbackAction({
        id: 't.l',
        key: 'l',
        category: 'Edit',
        displayName: '&Label',
        description: 'Does things',
      });
      const { actions } = await setup(actionModule('t', labelled));
      expect(actions.state(labelled)).toBe(actions.state(labelled));
      expect(actions.state(labelled).displayName()).toBe('&Label');
      expect(actions.state(labelled).description()).toBe('Does things');
    });
  });
});
