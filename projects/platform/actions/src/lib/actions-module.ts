import { defineModule, mergeLayers, msg } from '@meridian/core';
import { registerActions, separator, submenu } from './action';
import { CALLBACK_ACTIONS } from './callback-actions';
import { quickSearchProvider } from './quick-search/quick-search';

/**
 * The `meridian.actions` module: the built-in callback actions with their menu, toolbar and
 * keymap entries, the "Meridian Default" and "Eclipse-like" keymap profiles, and the actions
 * Quick Search provider.
 */
export const actionsModule = defineModule({
  id: 'meridian.actions',
  displayName: 'Meridian Actions',
  description:
    'Action registry, context-aware and callback actions, keybindings, presenters and Quick Search.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(registerActions(...CALLBACK_ACTIONS), {
    'Menu/Edit': [separator(200), separator(400), separator(500)],
    Toolbars: [
      submenu('File', msg('meridian.actions.toolbar.file'), 100),
      submenu('Edit', msg('meridian.actions.toolbar.edit'), 200),
    ],
    'Toolbars/Edit': [separator(200)],
    Keymaps: [
      {
        id: 'default',
        position: 100,
        attrs: { displayName: msg('meridian.actions.keymap.default') },
      },
      {
        id: 'eclipse',
        position: 200,
        attrs: { displayName: msg('meridian.actions.keymap.eclipse') },
      },
    ],
    'Keymaps/eclipse': [{ id: 'meridian.rename', attrs: { keys: 'Alt+Shift+R' } }],
    QuickSearch: [
      quickSearchProvider('actions', {
        category: msg('meridian.actions.quicksearch.actions'),
        position: 100,
        provider: () =>
          import('./quick-search/actions-provider').then((m) => m.ActionsQuickSearchProvider),
      }),
    ],
  }),
});
