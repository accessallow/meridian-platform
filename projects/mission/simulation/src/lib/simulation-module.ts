import { registerActions, submenu } from '@meridian/actions';
import { defineModule, mergeLayers, msg, service } from '@meridian/core';
import { CommandLink, Fleet, MissionClock, TelemetrySource } from '@mc/model';
import { fasterAction, pauseAction, speedAction } from './clock-actions';
import { SimulatedFleet } from './fleet-data';
import { SimulatedLink } from './simulated-link';
import { SimulatedTelemetry } from './simulated-telemetry';
import { SimulationClock } from './simulation-clock';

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
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  // One simulation behind both the telemetry and the command link.
  providers: [SimulatedTelemetry],
  services: [
    service({ id: 'mc.simulation.clock', token: MissionClock, useClass: SimulationClock }),
    service({ id: 'mc.simulation.fleet', token: Fleet, useClass: SimulatedFleet }),
    service({
      id: 'mc.simulation.telemetry',
      token: TelemetrySource,
      useFactory: (context) => context.injector.get(SimulatedTelemetry),
    }),
    service({ id: 'mc.simulation.link', token: CommandLink, useClass: SimulatedLink }),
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
  ),
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
});
