import { quickSearchProvider, registerActions, separator, submenu } from '@meridian/actions';
import { defineModule, mergeLayers, msg } from '@meridian/core';
import { modeEntry, registerView } from './view';
import { WINDOW_ACTIONS } from './window-actions';

/**
 * The `meridian.windows` module: the standard modes (documents in the center, explorer and
 * navigator on the left, properties on the right, output at the bottom), the Window menu and its
 * actions, and the Quick Search provider for windows.
 */
export const windowsModule = defineModule({
  id: 'meridian.windows',
  displayName: 'Meridian Windows',
  description: 'Window system: views, modes, layout, groups, roles, persistence.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(registerActions(...WINDOW_ACTIONS), {
    'Windows/Modes': [
      modeEntry({
        id: 'editor',
        kind: 'editor',
        area: 'center',
        displayName: msg('meridian.windows.mode.editor'),
        position: 100,
      }),
      modeEntry({
        id: 'explorer',
        kind: 'view',
        area: 'left',
        displayName: msg('meridian.windows.mode.explorer'),
        position: 100,
      }),
      modeEntry({
        id: 'navigator',
        kind: 'view',
        area: 'left',
        displayName: msg('meridian.windows.mode.navigator'),
        position: 200,
      }),
      modeEntry({
        id: 'properties',
        kind: 'view',
        area: 'right',
        displayName: msg('meridian.windows.mode.properties'),
        position: 100,
      }),
      modeEntry({
        id: 'output',
        kind: 'view',
        area: 'bottom',
        displayName: msg('meridian.windows.mode.output'),
        position: 100,
      }),
    ],
    Menu: [submenu('Window', msg('meridian.windows.menu'), 700)],
    'Menu/Window': [separator(1000), separator(1190), separator(1290), separator(1390)],
    QuickSearch: [
      quickSearchProvider('windows', {
        category: msg('meridian.windows.quicksearch'),
        position: 200,
        provider: () => import('./views-provider').then((m) => m.ViewsQuickSearchProvider),
      }),
    ],
  }),
});

/**
 * Developer tools, installed when the platform runs with `debug: true`: the Contribution
 * Inspector as a view (Tools › Contribution Inspector).
 */
export const windowsDebugModule = defineModule({
  id: 'meridian.windows.debug',
  displayName: 'Meridian Developer Tools',
  version: '0.1.0',
  dependencies: { 'meridian.windows': '^0.1.0' },
  layer: registerView({
    id: 'meridian.contributionInspector',
    component: () => import('@meridian/core').then((m) => m.ContributionInspector),
    mode: 'output',
    displayName: msg('meridian.windows.inspector'),
    icon: 'search',
    menuPath: 'Menu/Tools',
    menuPosition: 9000,
    persistence: 'onlyOpened',
  }),
});
