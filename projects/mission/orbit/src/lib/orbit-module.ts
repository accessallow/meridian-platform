import { defineModule } from '@meridian/core';

/** The `mc.orbit` module: orbit calculations as pure functions (a library, no contributions). */
export const orbitModule = defineModule({
  id: 'mc.orbit',
  displayName: 'Mission Control Orbits',
  description: 'Orbit propagation (SGP4), eclipses and coverage.',
  version: '0.1.0',
  activation: 'autoload',
  dependencies: { 'meridian.core': '^0.1.0', 'mc.model': '^0.1.0' },
});
