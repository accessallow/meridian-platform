import { registerActions } from '@meridian/actions';
import { defineModule, mergeLayers, service } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { AlarmLog } from '@mc/model';
import { acknowledgeAction, acknowledgeAllAction, shelveAction } from './alarm-actions';
import { AlarmMonitor } from './alarm-monitor';
import { ALARMS_VIEW, AlarmRequests } from './alarm-requests';

/** The `mc.alarms` module: limit monitoring, the Alarms view and the status bar's count. */
export const alarmsModule = defineModule({
  id: 'mc.alarms',
  displayName: 'Mission Control Alarms',
  description: 'Raises an alarm when telemetry leaves its limits.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
  },
  providers: [AlarmRequests],
  services: [service({ id: 'mc.alarms.log', token: AlarmLog, useClass: AlarmMonitor })],
  layer: mergeLayers(
    {
      Icons: [
        {
          id: 'mc-alarm',
          attrs: {
            paths: ['M8 3h8l5 5v8l-5 5H8l-5-5V8z', 'M12 8v5', 'M12 16v.5'],
            color: 'danger',
          },
        },
        {
          id: 'mc-warning',
          attrs: { paths: ['M12 4L2.5 20h19z', 'M12 10v4', 'M12 17v.5'], color: 'warning' },
        },
        {
          id: 'mc-cleared',
          attrs: {
            paths: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', 'M8 12l3 3 5-6'],
            color: 'muted',
          },
        },
      ],
      'StatusBar/Left': [
        {
          id: 'mc.alarms',
          position: 200,
          instance: () => import('./alarm-badge').then((m) => m.AlarmBadge),
        },
      ],
    },
    registerViews({
      id: ALARMS_VIEW,
      component: () => import('./alarms-view').then((m) => m.AlarmsView),
      mode: 'output',
      displayName: 'Alarms',
      icon: 'bell',
      openAtStartup: true,
      menuPosition: 140,
    }),
    registerActions(acknowledgeAction, acknowledgeAllAction, shelveAction),
  ),
});
