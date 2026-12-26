import { defineModule } from '@meridian/core';

/**
 * The `mc.model` module: an API-only autoload module. It holds Mission Control's types and
 * capability tokens; the other modules meet through them and do not depend on each other.
 */
export const missionModelModule = defineModule({
  id: 'mc.model',
  displayName: 'Mission Control Model',
  description: 'Mission Control domain types and capabilities (API only).',
  version: '0.1.0',
  activation: 'autoload',
  dependencies: { 'meridian.core': '^0.1.0' },
});
