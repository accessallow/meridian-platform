import { msg } from '@meridian/core';
import {
  actionPath,
  defineAction,
  defineCallbackAction,
  isActionDefinition,
  registerActions,
  separator,
  submenu,
} from './action';

describe('defineAction and defineCallbackAction', () => {
  it('tag the kind and keep everything else', () => {
    const perform = () => undefined;
    const action = defineAction({
      id: 'crm.export',
      category: 'Tools',
      displayName: 'Export',
      perform,
    });
    expect(action.kind).toBe('context');
    expect(action).toMatchObject({ perform });
    expect(
      defineCallbackAction({ id: 'x.copy', key: 'copy', category: 'Edit', displayName: 'Copy' })
        .kind,
    ).toBe('callback');
  });

  it('reject malformed ids and categories', () => {
    expect(() =>
      defineAction({ id: 'bad id', category: 'Edit', displayName: 'x', perform: () => undefined }),
    ).toThrow('Invalid action id "bad id". Use dot-separated names.');
    expect(() =>
      defineCallbackAction({ id: 'a.b', key: 'k', category: 'Edit/Sub', displayName: 'x' }),
    ).toThrow('Action "a.b" needs a single-segment category, not "Edit/Sub".');
    expect(() =>
      defineCallbackAction({ id: 'a.b', key: 'k', category: '', displayName: 'x' }),
    ).toThrow(/single-segment/);
  });
});

describe('isActionDefinition and actionPath', () => {
  it('recognise actions', () => {
    const action = defineAction({
      id: 'a.b',
      category: 'Edit',
      displayName: 'x',
      perform: () => undefined,
    });
    expect(isActionDefinition(action)).toBe(true);
    expect(isActionDefinition({ id: 'a', kind: 'other' })).toBe(false);
    expect(isActionDefinition(null)).toBe(false);
    expect(isActionDefinition('a')).toBe(false);
    expect(actionPath(action)).toBe('Actions/Edit/a.b');
  });
});

describe('registerActions', () => {
  it('puts each action in its category, links it into menus and toolbars, and binds its keys', () => {
    const remove = defineAction({
      id: 'crm.customer.delete',
      category: 'Edit',
      displayName: msg('crm.delete'),
      description: 'Deletes customers',
      icon: 'delete',
      keybinding: ['Delete', 'Ctrl+D'],
      references: [{ path: 'Menu/Edit', position: 300 }, { path: '/Toolbars/Edit/' }],
      perform: () => undefined,
    });
    const plain = defineCallbackAction({
      id: 'x.find',
      key: 'find',
      category: 'Edit',
      displayName: 'Find',
    });

    const layer = registerActions(remove, plain);
    const [entry, plainEntry] = layer['Actions/Edit'] ?? [];
    expect(entry?.id).toBe('crm.customer.delete');
    expect(entry?.attrs).toEqual({
      instanceOf: 'meridian.Action',
      kind: 'context',
      displayName: msg('crm.delete'),
      description: 'Deletes customers',
      icon: 'delete',
    });
    expect(entry?.instance?.()).toBe(remove);
    expect(plainEntry?.attrs).toEqual({
      instanceOf: 'meridian.Action',
      kind: 'callback',
      displayName: 'Find',
    });
    expect(layer['Menu/Edit']).toEqual([
      { id: 'crm.customer.delete', ref: 'Actions/Edit/crm.customer.delete', position: 300 },
    ]);
    expect(layer['Toolbars/Edit']).toEqual([
      { id: 'crm.customer.delete', ref: 'Actions/Edit/crm.customer.delete' },
    ]);
    expect(layer['Shortcuts']).toEqual([
      { id: 'crm.customer.delete', attrs: { keys: 'Delete', action: 'crm.customer.delete' } },
      { id: 'crm.customer.delete#2', attrs: { keys: 'Ctrl+D', action: 'crm.customer.delete' } },
    ]);
  });

  it('accepts a single keybinding string, and actions without references or keys', () => {
    const one = defineCallbackAction({
      id: 'x.save',
      key: 'save',
      category: 'File',
      displayName: 'Save',
      keybinding: 'Ctrl+S',
    });
    expect(registerActions(one)['Shortcuts']).toEqual([
      { id: 'x.save', attrs: { keys: 'Ctrl+S', action: 'x.save' } },
    ]);
    const bare = defineCallbackAction({
      id: 'x.bare',
      key: 'bare',
      category: 'File',
      displayName: 'Bare',
    });
    expect(Object.keys(registerActions(bare))).toEqual(['Actions/File']);
  });
});

describe('separator and submenu', () => {
  it('create menu structure entries', () => {
    expect(separator(200)).toEqual({
      id: 'separator-200',
      position: 200,
      attrs: { separator: true },
    });
    expect(separator(5, 'custom')).toEqual({
      id: 'custom',
      position: 5,
      attrs: { separator: true },
    });
    expect(submenu('File', '&File', 100)).toEqual({
      id: 'File',
      position: 100,
      attrs: { submenu: true, displayName: '&File' },
    });
    expect(submenu('More', 'More', undefined, 'plus')).toEqual({
      id: 'More',
      attrs: { submenu: true, displayName: 'More', icon: 'plus' },
    });
  });
});
