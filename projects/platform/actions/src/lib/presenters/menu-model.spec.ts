import { signal } from '@angular/core';
import { coreModule, defineModule, LayerDefinition, mergeLayers } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { defineAction, defineCallbackAction, registerActions, separator, submenu } from '../action';
import { actionsModule } from '../actions-module';
import { provideMeridianActions } from '../provide-actions';
import { MenuItem, MenuModel, withoutStraySeparators } from './menu-model';
import { parseMnemonic } from './mnemonic';

class Doc {
  readonly title = 'doc';
}

async function setup(layer: LayerDefinition) {
  const test = await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      defineModule({ id: 'm', displayName: 'm', version: '1.0.0', layer }),
    ],
    providers: [provideMeridianActions({ isMac: false })],
  });
  return { ...test, model: test.inject(MenuModel) };
}

const describeItems = (items: readonly MenuItem[]) =>
  items.map((i) => {
    switch (i.kind) {
      case 'separator':
        return '---';
      case 'command':
        return `command:${i.label}`;
      case 'presenter':
        return `presenter:${i.action.id}`;
      default:
        return `${i.kind}:${parseMnemonic(i.label()).text}`;
    }
  });

describe('MenuModel', () => {
  it('turns a menu folder into actions, separators and submenus, dropping stray separators', async () => {
    const open = defineCallbackAction({
      id: 'm.open',
      key: 'open',
      category: 'File',
      displayName: '&Open',
      icon: 'folder',
    });
    const { model } = await setup(
      mergeLayers(registerActions(open), {
        'Menu/Test': [
          separator(1, 'leading'),
          { id: 'm.open', ref: 'Actions/File/m.open', position: 10 },
          separator(20),
          separator(30),
          submenu('Recent', '&Recent Files', 40),
          { id: 'Export', position: 50, attrs: { displayName: 'Export' } },
          { id: 'unknown', position: 60, attrs: { label: 'not an action' } },
          separator(99),
        ],
        'Menu/Test/Recent': [
          { id: 'a', ref: 'Actions/File/m.open', attrs: { displayName: 'Reopen' } },
        ],
        'Menu/Test/Export': [{ id: 'm.open', ref: 'Actions/File/m.open' }],
      }),
    );
    const items = model.items('Menu/Test')();
    expect(describeItems(items)).toEqual([
      'action:Open',
      '---',
      'submenu:Recent Files',
      'submenu:Export',
    ]);
    const [first, , recent] = items;
    expect(first?.kind === 'action' && first.icon).toBe('folder');
    expect(recent?.kind === 'submenu' && recent.folder).toBe('Menu/Test/Recent');
    expect(describeItems(model.items('Menu/Test/Recent')())).toEqual(['action:Reopen']);
    expect(model.items('Menu/Test')).toBe(model.items('Menu/Test'));
  });

  it('shows dynamic submenus in menus, following their context', async () => {
    const docs = signal<string[]>(['a.txt']);
    const recent = defineAction({
      id: 'm.recent',
      category: 'File',
      displayName: 'Open Recent',
      menuItems: () =>
        docs().map((d, i) => ({ id: d, label: d, separatorBefore: i > 0, run: () => undefined })),
      perform: () => undefined,
    });
    const selection = defineAction({
      id: 'm.selection',
      category: 'File',
      displayName: 'Selection',
      context: { key: Doc, cardinality: 'any' },
      menuItems: (context) => [
        {
          id: 'count',
          label: `${String(context.length)} selected`,
          checked: true,
          disabled: true,
          icon: 'check',
          run: () => undefined,
        },
      ],
      perform: () => undefined,
    });
    const { model } = await setup(
      registerActions(
        { ...recent, references: [{ path: 'Menu/File', position: 1 }] },
        { ...selection, references: [{ path: 'Menu/File', position: 2 }] },
      ),
    );
    const [submenuItem, selectionItem] = model.items('Menu/File')();
    if (submenuItem?.kind !== 'submenu' || selectionItem?.kind !== 'submenu')
      throw new Error('expected submenus');
    expect(submenuItem.folder).toBeNull();
    expect(describeItems(submenuItem.items?.() ?? [])).toEqual(['command:a.txt']);
    docs.set(['a.txt', 'b.txt']);
    expect(describeItems(submenuItem.items?.() ?? [])).toEqual([
      'command:a.txt',
      '---',
      'command:b.txt',
    ]);
    expect(selectionItem.items?.()[0]).toMatchObject({
      label: '0 selected',
      checked: true,
      disabled: true,
      icon: 'check',
    });
  });

  it('uses custom presenters on toolbars only', async () => {
    const zoom = defineAction({
      id: 'm.zoom',
      category: 'View',
      displayName: 'Zoom',
      presenters: {
        toolbar: () =>
          class ZoomPresenter {
            readonly zoom = 1;
          },
      },
      references: [{ path: 'Toolbars/View' }, { path: 'Menu/View' }],
      perform: () => undefined,
    });
    const { model } = await setup(registerActions(zoom));
    expect(model.items('Toolbars/View', 'toolbar')()[0]?.kind).toBe('presenter');
    expect(model.items('Menu/View')()[0]?.kind).toBe('action');
  });
});

describe('withoutStraySeparators', () => {
  it('keeps separators only between items', () => {
    const sep = (id: string): MenuItem => ({ kind: 'separator', id });
    const cmd = (id: string): MenuItem => ({
      kind: 'command',
      id,
      label: id,
      run: () => undefined,
    });
    expect(
      withoutStraySeparators([sep('a'), cmd('x'), sep('b'), sep('c'), cmd('y'), sep('d')]).map(
        (i) => i.id,
      ),
    ).toEqual(['x', 'b', 'y']);
    expect(withoutStraySeparators([sep('only')])).toEqual([]);
  });
});

describe('parseMnemonic', () => {
  it('finds the first marked character and unescapes &&', () => {
    expect(parseMnemonic('Save &As…')).toEqual({ text: 'Save As…', mnemonic: 'A', index: 5 });
    expect(parseMnemonic('Fish && &Chips')).toEqual({
      text: 'Fish & Chips',
      mnemonic: 'C',
      index: 7,
    });
    expect(parseMnemonic('&One &Two')).toEqual({ text: 'One Two', mnemonic: 'O', index: 0 });
    expect(parseMnemonic('Plain')).toEqual({ text: 'Plain', mnemonic: null, index: -1 });
    expect(parseMnemonic('Trailing&')).toEqual({ text: 'Trailing&', mnemonic: null, index: -1 });
  });
});
