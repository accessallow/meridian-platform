import { inject, Injector } from '@angular/core';
import { ActionDefinition, defineAction } from '@meridian/actions';
import { I18nService, LifecycleManager, msg } from '@meridian/core';
import { DialogDescriptor, DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { BRANDING } from './branding';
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

/** View › Customize Toolbars: shows, hides and reorders toolbars and their buttons. */
export const customizeToolbarsAction = defineAction({
  id: 'meridian.shell.customizeToolbars',
  category: 'View',
  displayName: msg('meridian.shell.customizeToolbars'),
  keywords: ['toolbar', 'buttons'],
  references: [{ path: 'Menu/View', position: 310 }],
  perform: () => {
    const injector = inject(Injector);
    return inject(DialogDisplayer)
      .notify(
        new DialogDescriptor({
          title: msg('meridian.shell.customizeToolbarsTitle'),
          component: () =>
            import('./components/toolbar-customizer').then((m) => m.ToolbarCustomizer),
          options: [{ id: 'close', label: msg('meridian.shell.close'), primary: true }],
          injector,
          width: '440px',
        }),
      )
      .then(() => undefined);
  },
});

/** Help › About: the application's name and version. */
export const aboutAction = defineAction({
  id: 'meridian.shell.about',
  category: 'Help',
  displayName: msg('meridian.shell.about'),
  icon: 'info',
  references: [{ path: 'Menu/Help', position: 9000 }],
  perform: () => {
    const branding = inject(BRANDING);
    const i18n = inject(I18nService);
    const lines = [
      branding.version
        ? `${branding.applicationName} ${branding.version}`
        : branding.applicationName,
      branding.tagline ?? '',
      i18n.format(msg('meridian.shell.builtOn')),
    ].filter(Boolean);
    return inject(DialogDisplayer)
      .notify(
        new NotifyDescriptor.Message(
          lines.join('\n'),
          'info',
          i18n.format(msg('meridian.shell.aboutTitle', { name: branding.applicationName })),
        ),
      )
      .then(() => undefined);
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
  customizeToolbarsAction,
  aboutAction,
];
