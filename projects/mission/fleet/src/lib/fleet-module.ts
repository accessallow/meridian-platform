import { defineModule, mergeLayers, service } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { MissionFocus } from '@mc/model';
import { SelectionFocus } from './selection-focus';

/** The `mc.fleet` module: the Fleet view, and the mission focus that every view follows. */
export const fleetModule = defineModule({
  id: 'mc.fleet',
  displayName: 'Mission Control Fleet',
  description: 'The Fleet view and the satellite in focus.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  services: [service({ id: 'mc.fleet.focus', token: MissionFocus, useClass: SelectionFocus })],
  layer: mergeLayers(
    {
      Icons: [
        {
          id: 'mc-satellite',
          attrs: { paths: ['M10 10h4v4h-4z', 'M3 9h5v6H3z', 'M16 9h5v6h-5z', 'M8 12h2M14 12h2'] },
        },
        {
          id: 'mc-station',
          attrs: { paths: ['M5 5a10 10 0 0 0 14 14z', 'M12 12l5-5', 'M8 17l-3 4h8'] },
        },
      ],
    },
    registerViews({
      id: 'mc.fleetView',
      component: () => import('./fleet-view').then((m) => m.FleetView),
      mode: 'explorer',
      displayName: 'Fleet',
      icon: 'mc-satellite',
      openAtStartup: true,
      menuPosition: 100,
    }),
  ),
});
