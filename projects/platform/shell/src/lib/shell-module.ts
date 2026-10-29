import { registerActions, separator, submenu } from '@meridian/actions';
import { defineModule, mergeLayers, msg } from '@meridian/core';
import { SHELL_ACTIONS } from './shell-actions';

/**
 * The `meridian.shell` module: the menu bar's top-level menus, the shell actions (Exit, Quick
 * Search, Command Palette, Keyboard Shortcuts, Toolbars) and their Eclipse-like key bindings.
 */
export const shellModule = defineModule({
  id: 'meridian.shell',
  displayName: 'Meridian Shell',
  description: 'Main window (menubar, toolbars, status bar, quick search) and bootstrapMeridian.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.notifications': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(registerActions(...SHELL_ACTIONS), {
    Menu: [
      submenu('File', msg('meridian.shell.menu.file'), 100),
      submenu('Edit', msg('meridian.shell.menu.edit'), 200),
      submenu('View', msg('meridian.shell.menu.view'), 300),
      submenu('Tools', msg('meridian.shell.menu.tools'), 800),
      submenu('Help', msg('meridian.shell.menu.help'), 900),
    ],
    'Menu/File': [separator(8900)],
    'Menu/View': [separator(150), separator(250)],
    'Keymaps/eclipse': [
      { id: 'meridian.shell.quickSearch', attrs: { keys: 'Ctrl+3' } },
      { id: 'meridian.shell.commandPalette', attrs: { keys: 'Ctrl+Shift+L' } },
    ],
  }),
});
