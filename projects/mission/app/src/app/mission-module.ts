import { defineModule, mergeLayers } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { GUIDE_VIEW, Story } from './guide/story';

/**
 * The first layout, which overrides attributes of entries that other modules own: the lower views
 * get more room than an output window needs, Properties starts open, and the Globe and the Charts
 * are in front of the views they share a place with (the last one opened is).
 */
const FIRST_LAYOUT = {
  'Windows/Modes': [{ id: 'output', attrs: { weight: 0.4 } }],
  'Windows/Views': [
    { id: 'meridian.properties', attrs: { openAtStartup: true } },
    { id: 'mc.proceduresView', position: 90 },
    { id: 'mc.groundTrack', position: 100 },
    { id: 'mc.alarmsView', position: 110 },
    { id: 'mc.passesView', position: 115 },
    { id: 'mc.runsView', position: 118 },
    { id: 'mc.chartsView', position: 120 },
    { id: 'mc.welcome', position: 130 },
    { id: 'mc.globeView', position: 140 },
  ],
};

/**
 * Window › Layouts: one for each kind of work. Each keeps what the operator changes in it. A
 * view can have another place than usual: when planning, the map is worth the large one.
 */
const LAYOUTS = {
  'Windows/Roles': [
    { id: 'default', position: 100, attrs: { displayName: 'Overview' } },
    {
      id: 'anomaly',
      position: 200,
      attrs: {
        displayName: 'Anomaly',
        views: [
          'mc.proceduresView',
          'mc.fleetView',
          GUIDE_VIEW,
          { view: 'mc.chartsView', mode: 'editor' },
          'meridian.output',
          'mc.runsView',
          'mc.alarmsView',
          'meridian.properties',
          'mc.valuesView',
        ],
      },
    },
    {
      id: 'planning',
      position: 300,
      attrs: {
        displayName: 'Planning',
        views: [
          'mc.fleetView',
          GUIDE_VIEW,
          'mc.globeView',
          { view: 'mc.groundTrack', mode: 'editor' },
          'mc.passesView',
          'meridian.properties',
        ],
      },
    },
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
    'mc.screens': '^0.1.0',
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
  providers: [Story],
  layer: mergeLayers(
    FIRST_LAYOUT,
    LAYOUTS,
    registerViews({
      id: GUIDE_VIEW,
      component: () => import('./guide/guide-view').then((m) => m.GuideView),
      mode: 'navigator',
      displayName: 'Guide',
      icon: 'info',
      openAtStartup: true,
      menuPath: 'Menu/Help',
      menuPosition: 5,
    }),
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
