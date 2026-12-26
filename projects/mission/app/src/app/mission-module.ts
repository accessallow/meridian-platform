import { defineModule, mergeLayers } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/**
 * The first layout, which overrides attributes of the platform's own entries: the map gets more
 * room than an output window needs, and Properties starts open.
 */
const FIRST_LAYOUT = {
  'Windows/Modes': [{ id: 'output', attrs: { weight: 0.4 } }],
  'Windows/Views': [{ id: 'meridian.properties', attrs: { openAtStartup: true } }],
};

/** The `mc.studio` module: the application's own contributions, the Welcome document and layout. */
export const missionModule = defineModule({
  id: 'mc.studio',
  displayName: 'Meridian Mission Control',
  version: '0.1.0',
  dependencies: {
    'mc.branding': '^0.1.0',
    'mc.fleet': '^0.1.0',
    'mc.globe': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
    'mc.simulation': '^0.1.0',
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
  layer: mergeLayers(
    FIRST_LAYOUT,
    registerViews({
      id: 'mc.welcome',
      component: () => import('./welcome/welcome-view').then((m) => m.WelcomeView),
      mode: 'editor',
      displayName: 'Welcome',
      icon: 'mission-logo',
      openAtStartup: true,
      menuPath: 'Menu/Help',
      menuPosition: 10,
    }),
  ),
});
