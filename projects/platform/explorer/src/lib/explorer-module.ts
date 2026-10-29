import { defineModule, mergeLayers, msg } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { propertyEditors } from './property-sheet/property-editor';

const editors = () => import('./property-sheet/builtin-editors');

/**
 * The `meridian.explorer` module: the built-in property editors and the standard Properties
 * and Navigator views. The explorer views themselves are components used in a module's views.
 */
export const explorerModule = defineModule({
  id: 'meridian.explorer',
  displayName: 'Meridian Explorer',
  description: 'ExplorerManager, tree/outline/list/icon/choice views, property sheet, navigator.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(
    propertyEditors({
      string: () => editors().then((m) => m.StringEditor),
      number: () => editors().then((m) => m.NumberEditor),
      boolean: () => editors().then((m) => m.BooleanEditor),
      enum: () => editors().then((m) => m.EnumEditor),
      date: () => editors().then((m) => m.DateEditor),
      color: () => editors().then((m) => m.ColorEditor),
    }),
    registerViews(
      {
        id: 'meridian.properties',
        component: () => import('./standard-views/properties-view').then((m) => m.PropertiesView),
        mode: 'properties',
        displayName: msg('meridian.explorer.properties'),
        icon: 'properties',
        menuPosition: 200,
        persistence: 'always',
      },
      {
        id: 'meridian.navigator',
        component: () => import('./standard-views/navigator-view').then((m) => m.NavigatorView),
        mode: 'navigator',
        displayName: msg('meridian.explorer.navigator'),
        icon: 'navigator',
        menuPosition: 210,
        persistence: 'always',
      },
    ),
  ),
});
