import { inject } from '@angular/core';
import { ActionDefinition, defineAction } from '@meridian/actions';
import { I18nService, LifecycleManager, msg } from '@meridian/core';
import { ShellUi } from './shell-ui';
import { ToolbarsService } from './toolbars';

/** File › Exit: asks every module and exit guard, then shuts the application down. */
export const exitAction = defineAction({
  id: 'meridian.shell.exit',
  category: 'File',
  displayName: msg('meridian.shell.exit'),
  icon: 'exit',
  keybinding: 'Ctrl+Q',
  references: [{ path: 'Menu/File', position: 9000 }],
  perform: () =>
    inject(LifecycleManager)
      .exit()
      .then(() => undefined),
});

/** Moves the focus to the Quick Search box. */
export const quickSearchAction = defineAction({
  id: 'meridian.shell.quickSearch',
  category: 'View',
  displayName: msg('meridian.shell.quickSearch'),
  icon: 'search',
  keybinding: 'Ctrl+I',
  references: [{ path: 'Menu/View', position: 200 }],
  perform: () => {
    inject(ShellUi).focusQuickSearch();
  },
});

/** Opens the command palette. */
export const commandPaletteAction = defineAction({
  id: 'meridian.shell.commandPalette',
  category: 'View',
  displayName: msg('meridian.shell.commandPalette'),
  icon: 'keyboard',
  keybinding: 'Ctrl+Shift+P',
  keywords: ['commands', 'actions', 'run'],
  references: [{ path: 'Menu/View', position: 210 }],
  perform: () => {
    inject(ShellUi).openCommandPalette();
  },
});

/** Lists every key binding (a chord, to show chords off). */
export const keyboardShortcutsAction = defineAction({
  id: 'meridian.shell.keyboardShortcuts',
  category: 'Help',
  displayName: msg('meridian.shell.keyboardShortcuts'),
  icon: 'keyboard',
  keybinding: 'Ctrl+K Ctrl+S',
  keywords: ['keymap', 'keys', 'bindings'],
  references: [{ path: 'Menu/Help', position: 100 }],
  perform: () => {
    inject(ShellUi).openCommandPalette('shortcuts');
  },
});

/** View › Toolbars: a dynamic submenu with a checkbox per toolbar and "Reset Toolbars". */
export const toolbarsAction = defineAction({
  id: 'meridian.shell.toolbars',
  category: 'View',
  displayName: msg('meridian.shell.toolbars'),
  references: [{ path: 'Menu/View', position: 300 }],
  menuItems: () =>
    inject(ToolbarsService).menuItems(
      inject(I18nService).format(msg('meridian.shell.resetToolbars')),
    ),
  perform: () => undefined,
});

/** Restores the default toolbars. */
export const resetToolbarsAction = defineAction({
  id: 'meridian.shell.resetToolbars',
  category: 'View',
  displayName: msg('meridian.shell.resetToolbars'),
  perform: () => {
    inject(ToolbarsService).reset();
  },
});

/** Every shell action. */
export const SHELL_ACTIONS: readonly ActionDefinition[] = [
  exitAction,
  quickSearchAction,
  commandPaletteAction,
  keyboardShortcutsAction,
  toolbarsAction,
  resetToolbarsAction,
];
