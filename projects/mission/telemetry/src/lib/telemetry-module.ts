import { inject } from '@angular/core';
import { defineAction, quickSearchProvider, registerActions } from '@meridian/actions';
import { defineModule, mergeLayers } from '@meridian/core';
import { modeEntry, registerViews, WindowManager } from '@meridian/windows';
import { TELEMETRY_ACTIONS_FOLDER, TelemetryChannel } from '@mc/model';
import { CHART_VIEW, openChart } from './chart-view-id';

/** Open Chart: a chart of each selected telemetry point, in a tab of its own. */
export const openChartAction = defineAction<TelemetryChannel>({
  id: 'mc.telemetry.openChart',
  category: 'Mission',
  displayName: 'Open &Chart',
  icon: 'mc-chart',
  context: { key: TelemetryChannel, cardinality: 'many' },
  references: [
    { path: 'Menu/Mission', position: 310 },
    { path: TELEMETRY_ACTIONS_FOLDER, position: 100 },
    { path: 'Mission/Alarm/Actions', position: 200 },
  ],
  perform: async (channels) => {
    const windows = inject(WindowManager);
    for (const channel of channels) await openChart(windows, channel);
  },
});

/** The `mc.telemetry` module: the Telemetry and Charts views, and charts in their own tabs. */
export const telemetryModule = defineModule({
  id: 'mc.telemetry',
  displayName: 'Mission Control Telemetry',
  description: 'Live charts and values.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
  },
  layer: mergeLayers(
    {
      QuickSearch: [
        quickSearchProvider('mc.points', {
          category: 'Telemetry',
          position: 60,
          provider: () => import('./point-search').then((m) => m.PointSearch),
        }),
      ],
      Icons: [
        { id: 'mc-chart', attrs: { paths: ['M4 4v16h16', 'M7 15l4-5 3 3 5-7'] } },
        { id: 'mc-values', attrs: { paths: ['M4 5h16v14H4z', 'M4 10h16M4 14.5h16M13 5v14'] } },
      ],
      // Below Properties: both describe the satellite in focus.
      'Windows/Modes': [
        modeEntry({
          id: 'telemetry',
          kind: 'view',
          area: 'right',
          displayName: 'Telemetry',
          position: 200,
        }),
      ],
    },
    registerViews(
      {
        id: 'mc.valuesView',
        component: () => import('./values-view').then((m) => m.ValuesView),
        mode: 'telemetry',
        displayName: 'Telemetry',
        icon: 'mc-values',
        openAtStartup: true,
        menuPosition: 130,
      },
      {
        id: 'mc.chartsView',
        component: () => import('./charts-view').then((m) => m.ChartsView),
        mode: 'output',
        displayName: 'Charts',
        icon: 'mc-chart',
        openAtStartup: true,
        menuPosition: 125,
      },
      {
        id: CHART_VIEW,
        component: () => import('./chart-view').then((m) => m.ChartView),
        mode: 'editor',
        displayName: 'Chart',
        icon: 'mc-chart',
        singleton: false,
        menuPath: null,
      },
    ),
    registerActions(openChartAction),
  ),
});
