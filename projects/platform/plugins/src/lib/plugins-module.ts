import { inject } from '@angular/core';
import { defineAction, registerActions } from '@meridian/actions';
import { defineModule, mergeLayers, msg, StartupTask } from '@meridian/core';
import { registerViews, WindowManager } from '@meridian/windows';
import { PluginService } from './plugin-service';

/** The Plugin Manager view's id. */
export const PLUGIN_MANAGER_VIEW_ID = 'meridian.pluginManager';

/** Tools › Plugins: the Plugin Manager. */
export const pluginsAction = defineAction({
  id: 'meridian.plugins.show',
  category: 'Tools',
  displayName: msg('meridian.plugins.show'),
  icon: 'plus',
  keywords: ['plugins', 'update centre', 'install', 'extensions'],
  references: [{ path: 'Menu/Tools', position: 8000 }],
  perform: () =>
    inject(WindowManager)
      .open(PLUGIN_MANAGER_VIEW_ID)
      .then(() => undefined),
});

/**
 * The `meridian.plugins` module: the Plugin Manager view and Tools › Plugins, and, as a startup
 * task, loading the installed plugins again before the window layout is restored.
 */
export const pluginsModule = defineModule({
  id: 'meridian.plugins',
  displayName: 'Meridian Plugins',
  description: 'Plugin catalogue, federation loader, Plugin Manager UI.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  services: [
    {
      id: 'meridian.plugins.restore',
      token: StartupTask,
      useFactory: (context) => {
        const service = context.injector.get(PluginService);
        return { run: () => service.restore() };
      },
    },
  ],
  layer: mergeLayers(
    registerActions(pluginsAction),
    registerViews({
      id: PLUGIN_MANAGER_VIEW_ID,
      component: () => import('./plugin-manager').then((m) => m.PluginManager),
      mode: 'editor',
      displayName: msg('meridian.plugins.manager'),
      icon: 'plus',
      menuPath: null,
    }),
  ),
});
