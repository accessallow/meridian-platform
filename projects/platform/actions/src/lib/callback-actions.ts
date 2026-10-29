import { msg } from '@meridian/core';
import { CallbackAction, defineCallbackAction } from './action';

/** The keys of the built-in callback actions, for a view's {@link ActionMap}. */
export const CallbackKeys = {
  cut: 'cut',
  copy: 'copy',
  paste: 'paste',
  delete: 'delete',
  rename: 'rename',
  find: 'find',
  undo: 'undo',
  redo: 'redo',
  save: 'save',
  saveAll: 'saveAll',
  close: 'close',
  selectAll: 'selectAll',
  refresh: 'refresh',
} as const;

function callback(
  key: keyof typeof CallbackKeys,
  category: string,
  icon: string,
  keybinding: string | readonly string[],
  references: readonly { path: string; position: number }[],
): CallbackAction {
  return defineCallbackAction({
    id: `meridian.${key}`,
    key: CallbackKeys[key],
    category,
    displayName: msg(`meridian.actions.${key}`),
    icon,
    keybinding,
    references,
  });
}

/** The built-in callback actions. Views handle them through their {@link ActionMap}. */
export const CALLBACK_ACTIONS: readonly CallbackAction[] = [
  callback('undo', 'Edit', 'undo', 'Ctrl+Z', [
    { path: 'Menu/Edit', position: 100 },
    { path: 'Toolbars/Edit', position: 100 },
  ]),
  callback(
    'redo',
    'Edit',
    'redo',
    ['Ctrl+Y', 'Ctrl+Shift+Z'],
    [
      { path: 'Menu/Edit', position: 110 },
      { path: 'Toolbars/Edit', position: 110 },
    ],
  ),
  callback('cut', 'Edit', 'cut', 'Ctrl+X', [
    { path: 'Menu/Edit', position: 300 },
    { path: 'Toolbars/Edit', position: 300 },
  ]),
  callback('copy', 'Edit', 'copy', 'Ctrl+C', [
    { path: 'Menu/Edit', position: 310 },
    { path: 'Toolbars/Edit', position: 310 },
  ]),
  callback('paste', 'Edit', 'paste', 'Ctrl+V', [
    { path: 'Menu/Edit', position: 320 },
    { path: 'Toolbars/Edit', position: 320 },
  ]),
  callback('delete', 'Edit', 'delete', 'Delete', [{ path: 'Menu/Edit', position: 330 }]),
  callback('rename', 'Edit', 'rename', 'F2', [{ path: 'Menu/Edit', position: 340 }]),
  callback('selectAll', 'Edit', 'select-all', 'Ctrl+A', [{ path: 'Menu/Edit', position: 410 }]),
  callback('find', 'Edit', 'search', 'Ctrl+F', [{ path: 'Menu/Edit', position: 510 }]),
  callback('save', 'File', 'save', 'Ctrl+S', [
    { path: 'Menu/File', position: 400 },
    { path: 'Toolbars/File', position: 100 },
  ]),
  callback('saveAll', 'File', 'save-all', 'Ctrl+Shift+S', [
    { path: 'Menu/File', position: 410 },
    { path: 'Toolbars/File', position: 110 },
  ]),
  // Browsers reserve Ctrl+W and Ctrl+F4 for closing the tab.
  callback('close', 'File', 'close', 'Ctrl+Alt+W', [{ path: 'Menu/File', position: 500 }]),
  callback('refresh', 'View', 'refresh', 'F5', [{ path: 'Menu/View', position: 100 }]),
];
