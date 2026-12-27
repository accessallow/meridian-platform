import { registerActions, submenu } from '@meridian/actions';
import { defineModule, mergeLayers, msg, service } from '@meridian/core';
import { registerOptionsCategories, registerOptionsPanels } from '@meridian/options';
import {
  CommandLink,
  Exercises,
  Fleet,
  MissionClock,
  SatelliteSystems,
  TelemetrySource,
} from '@mc/model';
import { fasterAction, pauseAction, speedAction } from './clock-actions';
import { SimulatedFleet } from './fleet-data';
import { SimulatedExercises } from './simulated-exercises';
import { SimulatedLink } from './simulated-link';
import { SimulatedSystems } from './simulated-systems';
import { SimulatedTelemetry } from './simulated-telemetry';
import { SimulationClock } from './simulation-clock';
import { SimulationSettings } from './simulation-settings';

/**
 * The `mc.simulation` module: the mission clock with its menu, toolbar and status bar display,
 * and the invented fleet with its telemetry and command link. A module over real data would
 * provide the same capabilities instead.
 */
export const simulationModule = defineModule({
  id: 'mc.simulation',
  displayName: 'Mission Simulation',
  description: 'The mission clock, the simulated fleet and its telemetry.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.options': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  // One simulation behind both the telemetry and the command link.
  providers: [SimulationSettings, SimulatedTelemetry],
  services: [
    service({ id: 'mc.simulation.clock', token: MissionClock, useClass: SimulationClock }),
    service({ id: 'mc.simulation.fleet', token: Fleet, useClass: SimulatedFleet }),
    service({
      id: 'mc.simulation.telemetry',
      token: TelemetrySource,
      useFactory: (context) => context.injector.get(SimulatedTelemetry),
    }),
    service({ id: 'mc.simulation.link', token: CommandLink, useClass: SimulatedLink }),
    service({ id: 'mc.simulation.systems', token: SatelliteSystems, useClass: SimulatedSystems }),
    service({ id: 'mc.simulation.exercises', token: Exercises, useClass: SimulatedExercises }),
  ],
  layer: mergeLayers(
    {
      Menu: [submenu('Mission', msg('mc.simulation.menu'), 400)],
      Toolbars: [submenu('Mission', msg('mc.simulation.toolbar'), 400)],
      Icons: [
        { id: 'mc-pause', attrs: { paths: ['M8 5v14', 'M16 5v14'] } },
        { id: 'mc-speed', attrs: { paths: ['M4 6l7 6-7 6z', 'M12 6l7 6-7 6z'] } },
      ],
      'StatusBar/Left': [
        {
          id: 'mc.clock',
          position: 100,
          instance: () => import('./clock-widget').then((m) => m.ClockWidget),
        },
      ],
    },
    registerActions(pauseAction, speedAction, fasterAction),
    registerOptionsCategories({
      id: 'mission',
      displayName: 'Mission Control',
      icon: 'mission-logo',
      position: 50,
      keywords: ['satellite', 'telemetry'],
    }),
    registerOptionsPanels(
      {
        id: 'units',
        category: 'mission',
        displayName: 'Units and Time',
        position: 100,
        keywords: ['temperature', 'celsius', 'fahrenheit', 'clock', 'day of year'],
        component: () => import('./units-options').then((m) => m.UnitsOptions),
      },
      {
        id: 'limits',
        category: 'mission',
        displayName: 'Limits',
        position: 200,
        keywords: ['alarm', 'warning', 'threshold', 'battery'],
        component: () => import('./limits-options').then((m) => m.LimitsOptions),
      },
    ),
  ),
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
});
