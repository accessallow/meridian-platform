import { quickSearchProvider, registerActions } from '@meridian/actions';
import { defineModule, mergeLayers, service } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { PassPlan } from '@mc/model';
import { bookPassAction, cancelBookingAction, planPassAction } from './pass-actions';
import { PassPlanner } from './pass-planner';
import { PASSES_VIEW, PassRequests } from './pass-requests';

/** The `mc.passes` module: when the ground stations see the satellites, and what for. */
export const passesModule = defineModule({
  id: 'mc.passes',
  displayName: 'Mission Control Passes',
  description: 'The Passes view, and planning contacts with ground stations.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  providers: [PassRequests],
  services: [service({ id: 'mc.passes.plan', token: PassPlan, useClass: PassPlanner })],
  layer: mergeLayers(
    {
      QuickSearch: [
        quickSearchProvider('mc.stations', {
          category: 'Ground stations',
          position: 55,
          provider: () => import('./station-search').then((m) => m.StationSearch),
        }),
      ],
      Icons: [
        {
          id: 'mc-pass',
          attrs: { paths: ['M3 18a9 9 0 0 1 18 0', 'M12 18V9', 'M12 9l5-5', 'M17 8V4h-4'] },
        },
      ],
    },
    registerViews({
      id: PASSES_VIEW,
      component: () => import('./passes-view').then((m) => m.PassesView),
      mode: 'output',
      displayName: 'Passes',
      icon: 'mc-pass',
      openAtStartup: true,
      menuPosition: 150,
    }),
    registerActions(planPassAction, bookPassAction, cancelBookingAction),
  ),
});
