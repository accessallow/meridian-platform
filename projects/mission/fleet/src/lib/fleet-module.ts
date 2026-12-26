import { quickSearchProvider } from '@meridian/actions';
import { defineModule, mergeLayers, service } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { MissionFocus } from '@mc/model';
import { SelectionFocus } from './selection-focus';

const SATELLITE_PATHS = ['M10 10h4v4h-4z', 'M3 9h5v6H3z', 'M16 9h5v6h-5z', 'M8 12h2M14 12h2'];
/** Above the satellite: a triangle or an exclamation mark, so that colour alone never tells. */
const WARNING_MARK = ['M12 1.5L15.5 7h-7z'];
const ALARM_MARK = ['M12 1v4', 'M12 7.3v.2'];

/** The `mc.fleet` module: the Fleet view, and the mission focus that every view follows. */
export const fleetModule = defineModule({
  id: 'mc.fleet',
  displayName: 'Mission Control Fleet',
  description: 'The Fleet view and the satellite in focus.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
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
      QuickSearch: [
        quickSearchProvider('mc.satellites', {
          category: 'Satellites',
          position: 50,
          provider: () => import('./satellite-search').then((m) => m.SatelliteSearch),
        }),
      ],
      Icons: [
        {
          id: 'mc-satellite',
          attrs: { paths: SATELLITE_PATHS },
        },
        {
          id: 'mc-satellite-warning',
          attrs: { paths: [...SATELLITE_PATHS, ...WARNING_MARK], color: 'warning' },
        },
        {
          id: 'mc-satellite-alarm',
          attrs: { paths: [...SATELLITE_PATHS, ...ALARM_MARK], color: 'danger' },
        },
        { id: 'mc-point', attrs: { paths: ['M3 12h4l3-7 4 14 3-7h4'] } },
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
