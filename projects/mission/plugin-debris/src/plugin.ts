import { registerActions, submenu } from '@meridian/actions';
import { defineModule, mergeLayers, service } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { AlarmSource } from '@mc/model';
import { APPROACHES_VIEW } from './approach';
import { nextApproachAction, showApproachAction } from './approach-actions';
import { ApproachRequests } from './approach-requests';
import { ApproachWatch } from './approach-watch';

/**
 * Debris Watch, the `mc.debris` plugin: built and served separately, listed in the plugin
 * catalogue and installed at runtime from the Plugin Manager, without a reload. It adds a Debris
 * menu, the Close Approaches view, an entry in every satellite's context menu, and alarms.
 */
export const plugin = defineModule({
  id: 'mc.debris',
  displayName: 'Debris Watch',
  description: 'Close approaches of debris to the fleet.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  providers: [ApproachRequests, ApproachWatch],
  services: [
    service({
      id: 'mc.debris.alarms',
      token: AlarmSource,
      useFactory: ({ injector }) => injector.get(ApproachWatch),
    }),
  ],
  layer: mergeLayers(
    {
      Menu: [submenu('Debris', '&Debris', 450)],
      Icons: [
        {
          id: 'mc-approach',
          attrs: { paths: ['M3 5l18 14', 'M3 19L21 5', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6'] },
        },
        {
          id: 'mc-approach-warning',
          attrs: { paths: ['M12 4L2.5 20h19z', 'M12 10v4', 'M12 17v.5'], color: 'warning' },
        },
        {
          id: 'mc-approach-alarm',
          attrs: {
            paths: ['M8 3h8l5 5v8l-5 5H8l-5-5V8z', 'M12 8v5', 'M12 16v.5'],
            color: 'danger',
          },
        },
      ],
    },
    registerViews({
      id: APPROACHES_VIEW,
      component: () => import('./approaches-view').then((m) => m.ApproachesView),
      mode: 'output',
      displayName: 'Close Approaches',
      icon: 'mc-approach',
      menuPath: 'Menu/Debris',
      menuPosition: 100,
    }),
    registerActions(showApproachAction, nextApproachAction),
  ),
});
