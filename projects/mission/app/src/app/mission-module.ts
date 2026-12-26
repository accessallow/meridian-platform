import { defineModule } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/** The `mc.studio` module: the application's own contributions, for now the Welcome document. */
export const missionModule = defineModule({
  id: 'mc.studio',
  displayName: 'Meridian Mission Control',
  version: '0.1.0',
  dependencies: {
    'mc.branding': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.options': '^0.1.0',
    'meridian.output': '^0.1.0',
    'meridian.plugins': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.resources': '^0.1.0',
    'meridian.shell': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  layer: registerViews({
    id: 'mc.welcome',
    component: () => import('./welcome/welcome-view').then((m) => m.WelcomeView),
    mode: 'editor',
    displayName: 'Welcome',
    icon: 'mission-logo',
    openAtStartup: true,
    menuPath: 'Menu/Help',
    menuPosition: 10,
  }),
});
