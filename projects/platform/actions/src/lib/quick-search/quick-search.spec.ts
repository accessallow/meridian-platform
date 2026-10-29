import { inject } from '@angular/core';
import {
  AbstractLookup,
  coreModule,
  defineModule,
  InstanceContent,
  LayerEntry,
  MODULE_CONTEXT,
  msg,
} from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { ActionDefinition, defineAction, defineCallbackAction, registerActions } from '../action';
import { ActionMap } from '../action-map';
import { actionsModule } from '../actions-module';
import { provideMeridianActions } from '../provide-actions';
import { fuzzyMatch } from './fuzzy';
import { QuickSearchItem, quickSearchProvider, QuickSearchService } from './quick-search';

describe('fuzzyMatch', () => {
  it('prefers contiguous matches at the start, then at word starts', () => {
    const start = fuzzyMatch('save', 'Save All');
    const word = fuzzyMatch('all', 'Save All');
    const inside = fuzzyMatch('ave', 'Save All');
    expect(start?.ranges).toEqual([[0, 4]]);
    expect(word?.ranges).toEqual([[5, 8]]);
    expect(start && word && inside && start.score > word.score && word.score > inside.score).toBe(
      true,
    );
  });

  it('matches characters in order, merging consecutive ranges, and ignores spaces in the query', () => {
    expect(fuzzyMatch('sa l', 'Save All')?.ranges).toEqual([
      [0, 2],
      [6, 7],
    ]);
    expect(fuzzyMatch('nc', 'New Customer')?.ranges).toEqual([
      [0, 1],
      [4, 5],
    ]);
    expect(fuzzyMatch('xyz', 'Save All')).toBeNull();
    expect(fuzzyMatch('ls', 'Save All')).toBeNull();
  });

  it('scores word starts and camel case higher', () => {
    const camel = fuzzyMatch('nc', 'newCustomer');
    const plain = fuzzyMatch('nc', 'nacre');
    expect(camel && plain && camel.score > plain.score).toBe(true);
  });

  it('matches everything for an empty query', () => {
    expect(fuzzyMatch('  ', 'anything')).toEqual({ score: 0, ranges: [] });
  });
});

const item = (id: string, score: number): QuickSearchItem => ({
  id,
  title: id,
  score,
  run: () => undefined,
});

class ClassProvider {
  readonly module = inject(MODULE_CONTEXT).id;
  search(query: string) {
    return [item(`${this.module}:${query}`, 1)];
  }
}

function providers(entries: LayerEntry[]) {
  return defineModule({
    id: 'qs',
    displayName: 'qs',
    version: '1.0.0',
    layer: { QuickSearch: entries },
  });
}

async function setup(entries: LayerEntry[] = [], extra: readonly ActionDefinition[] = []) {
  const test = await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      providers(entries),
      defineModule({
        id: 'acts',
        displayName: 'acts',
        version: '1.0.0',
        layer: registerActions(...extra),
      }),
    ],
    providers: [provideMeridianActions({ isMac: false })],
  });
  return { ...test, search: test.inject(QuickSearchService) };
}

describe('QuickSearchService', () => {
  it('searches providers in order, sorts by score, limits and drops empty groups', async () => {
    const { search } = await setup([
      quickSearchProvider('second', {
        category: 'Second',
        position: 300,
        provider: () => ({ search: () => [item('s', 1)] }),
      }),
      quickSearchProvider('first', {
        category: msg('qs.first', undefined, 'First'),
        position: 200,
        provider: () =>
          Promise.resolve({ search: () => [item('low', 1), item('high', 9), item('mid', 5)] }),
      }),
      quickSearchProvider('empty', {
        category: 'Empty',
        position: 400,
        provider: () => ({ search: () => [] }),
      }),
    ]);
    const groups = await search.search('x', { providers: ['first', 'second', 'empty'], limit: 2 });
    expect(groups.map((g) => [g.providerId, g.category, g.items.map((i) => i.id)])).toEqual([
      ['first', 'First', ['high', 'mid']],
      ['second', 'Second', ['s']],
    ]);
  });

  it('creates class providers once, in their module injector', async () => {
    const { search } = await setup([
      quickSearchProvider('cls', { category: 'Class', provider: () => ClassProvider }),
    ]);
    const first = await search.search('a', { providers: ['cls'] });
    const second = await search.search('b', { providers: ['cls'] });
    expect(first[0]?.items[0]?.id).toBe('qs:a');
    expect(second[0]?.items[0]?.id).toBe('qs:b');
  });

  it('survives failing and malformed providers, and stops when aborted', async () => {
    const { search, log } = await setup([
      quickSearchProvider('broken', {
        category: 'Broken',
        provider: () => ({ search: () => Promise.reject(new Error('offline')) }),
      }),
      quickSearchProvider('junk', {
        category: 'Junk',
        provider: () => 42 as unknown as ClassProvider,
      }),
      quickSearchProvider('ok', {
        category: 'Ok',
        provider: () => ({ search: () => [item('ok', 1)] }),
      }),
    ]);
    expect(
      (await search.search('x', { providers: ['broken', 'junk', 'ok'] })).map((g) => g.providerId),
    ).toEqual(['ok']);
    expect(log.records().map((r) => r.message)).toEqual(
      expect.arrayContaining([
        'Quick Search provider "broken" failed.',
        'Quick Search entry "junk" is not a provider.',
      ]),
    );

    const controller = new AbortController();
    controller.abort();
    expect(await search.search('x', { signal: controller.signal })).toEqual([]);
  });

  it('finds enabled actions by label and keywords, with shortcuts, and runs them', async () => {
    const run = vi.fn();
    const newCustomer = defineAction({
      id: 'crm.newCustomer',
      category: 'File',
      displayName: '&New Customer…',
      description: 'Create a customer',
      icon: 'plus',
      keywords: ['client', 'add'],
      keybinding: 'Ctrl+Alt+N',
      perform: run,
    });
    const { search } = await setup([], [newCustomer]);

    const [byTitle] = await search.search('new cust', { providers: ['actions'] });
    const found = byTitle?.items.find((i) => i.id === 'crm.newCustomer');
    expect(found).toMatchObject({
      title: 'New Customer…',
      detail: 'Create a customer',
      icon: 'plus',
      shortcut: 'Ctrl+Alt+N',
    });
    expect(byTitle?.category).toBe('Actions');

    const [byKeyword] = await search.search('client', { providers: ['actions'] });
    expect(byKeyword?.items.map((i) => i.id)).toEqual(['crm.newCustomer']);

    await found?.run();
    expect(run).toHaveBeenCalled();
  });

  it('leaves out disabled actions', async () => {
    const copy = defineCallbackAction({
      id: 't.copyThing',
      key: 'copyThing',
      category: 'Edit',
      displayName: 'Copy Thing',
    });
    const { search, globalContext } = await setup([], [copy]);
    expect(await search.search('copy thing', { providers: ['actions'] })).toEqual([]);

    const map = new ActionMap();
    map.set('copyThing', { perform: () => undefined });
    const content = new InstanceContent();
    content.add(map);
    globalContext.setActiveLookup(new AbstractLookup(content));
    const [group] = await search.search('copy thing', { providers: ['actions'] });
    expect(group?.items[0]?.id).toBe('t.copyThing');
  });
});
