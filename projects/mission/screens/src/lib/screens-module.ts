import { defineModule } from '@meridian/core';
import { registerScreens } from '@mc/model';

/**
 * The `mc.screens` module: the operating screens of Mission Control. Each is loaded when a
 * procedure asks for it. A plugin adds one in the same way.
 */
export const screensModule = defineModule({
  id: 'mc.screens',
  displayName: 'Mission Control Screens',
  description: 'Operating screens for procedures: downlink, recovery, power, attitude, manoeuvre.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'mc.model': '^0.1.0',
    'mc.orbit': '^0.1.0',
  },
  layer: registerScreens(
    {
      id: 'downlink',
      displayName: 'Downlink',
      position: 100,
      figures: ['downlink.margin', 'downlink.rate', 'downlink.sent', 'payload.storage'],
      component: () => import('./downlink-screen').then((m) => m.DownlinkScreen),
    },
    {
      id: 'recovery',
      displayName: 'Recovery',
      position: 200,
      figures: ['computer.units', 'attitude.sun', 'power.charge', 'computer.safe'],
      component: () => import('./recovery-screen').then((m) => m.RecoveryScreen),
    },
    {
      id: 'power',
      displayName: 'Power',
      position: 300,
      figures: ['power.charge', 'power.forecast', 'thermal.battery', 'power.load'],
      component: () => import('./power-screen').then((m) => m.PowerScreen),
    },
    {
      id: 'attitude',
      displayName: 'Attitude',
      position: 400,
      figures: ['attitude.fastest', 'attitude.momentum', 'attitude.error', 'attitude.vibration'],
      component: () => import('./attitude-screen').then((m) => m.AttitudeScreen),
    },
    {
      id: 'manoeuvre',
      displayName: 'Manoeuvre',
      position: 500,
      figures: ['orbit.miss', 'propulsion.bed', 'attitude.burn', 'propulsion.gained'],
      component: () => import('./manoeuvre-screen').then((m) => m.ManoeuvreScreen),
    },
  ),
});
