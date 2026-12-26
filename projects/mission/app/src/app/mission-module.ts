import { defineModule, mergeLayers } from '@meridian/core';
import { registerViews } from '@meridian/windows';

/**
 * The first layout, which overrides attributes of entries that other modules own: the lower views
 * get more room than an output window needs, Properties starts open, and the Charts are in front
 * of the views they share a place with (the last one opened is).
 */
const FIRST_LAYOUT = {
  'Windows/Modes': [{ id: 'output', attrs: { weight: 0.4 } }],
  'Windows/Views': [
    { id: 'meridian.properties', attrs: { openAtStartup: true } },
    { id: 'mc.proceduresView', position: 90 },
    { id: 'mc.groundTrack', position: 100 },
    { id: 'mc.alarmsView', position: 110 },
    { id: 'mc.passesView', position: 115 },
    { id: 'mc.chartsView', position: 120 },
  ],
};

/** The `mc.studio` module: the application's own contributions, the Welcome document and layout. */
export const missionModule = defineModule({
  id: 'mc.studio',
  displayName: 'Meridian Mission Control',
  version: '0.1.0',
  dependencies: {
    'mc.alarms': '^0.1.0',
    'mc.branding': '^0.1.0',
    'mc.fleet': '^0.1.0',
    'mc.globe': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
    'mc.passes': '^0.1.0',
    'mc.procedures': '^0.1.0',
    'mc.simulation': '^0.1.0',
    'mc.telemetry': '^0.1.0',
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
