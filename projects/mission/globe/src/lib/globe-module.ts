import { inject } from '@angular/core';
import { defineAction, registerActions } from '@meridian/actions';
import { DefaultLookup, defineModule, mergeLayers, msg } from '@meridian/core';
import { registerViews, WindowManager } from '@meridian/windows';
import { MissionFocus, Satellite, SATELLITE_ACTIONS_FOLDER } from '@mc/model';
import { GlobeRequests } from './mission-scene';

const GLOBE_VIEW = 'mc.globeView';

/** Show on Globe: opens the globe with the selected satellite in the middle. */
export const showOnGlobeAction = defineAction<Satellite>({
  id: 'mc.globe.show',
  category: 'Mission',
  displayName: msg('mc.globe.show'),
  icon: 'mc-globe',
  context: { key: Satellite, cardinality: 'one' },
  keybinding: 'Ctrl+Shift+G',
  references: [
    { path: 'Menu/Mission', position: 300 },
    { path: SATELLITE_ACTIONS_FOLDER, position: 100 },
  ],
  perform: async ([satellite]) => {
    if (!satellite) return;
    const windows = inject(WindowManager);
    const requests = inject(GlobeRequests);
    inject(DefaultLookup).lookup(MissionFocus)?.select(satellite);
    await windows.open(GLOBE_VIEW);
    requests.requestCentre();
  },
});

/** The `mc.globe` module: the Globe and the Ground Track views. */
export const globeModule = defineModule({
  id: 'mc.globe',
  displayName: 'Mission Control Globe',
  description: 'The globe and the ground track map.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  providers: [GlobeRequests],
  layer: mergeLayers(
    {
      Icons: [
        {
          id: 'mc-globe',
          attrs: {
            paths: [
              'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18',
              'M3 12h18',
              'M12 3c5 5 5 13 0 18c-5-5-5-13 0-18',
            ],
          },
        },
        {
          id: 'mc-map',
          attrs: { paths: ['M3 6h18v12H3z', 'M3 14c4-8 6-8 9-2s5 6 9-2'] },
        },
        {
          id: 'mc-centre',
          attrs: { paths: ['M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8', 'M12 2v4M12 18v4M2 12h4M18 12h4'] },
        },
        { id: 'mc-zoom-in', attrs: { paths: ['M12 5v14', 'M5 12h14'] } },
        { id: 'mc-zoom-out', attrs: { paths: ['M5 12h14'] } },
      ],
    },
    registerViews(
      {
        id: GLOBE_VIEW,
        component: () => import('./globe-view').then((m) => m.GlobeView),
        mode: 'editor',
        displayName: msg('mc.globe.globe'),
        icon: 'mc-globe',
        openAtStartup: true,
        menuPosition: 110,
      },
      {
        id: 'mc.groundTrack',
        component: () => import('./ground-track').then((m) => m.GroundTrack),
        mode: 'output',
        displayName: msg('mc.globe.groundTrack'),
        icon: 'mc-map',
        openAtStartup: true,
        menuPosition: 120,
      },
    ),
    registerActions(showOnGlobeAction),
  ),
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
});
