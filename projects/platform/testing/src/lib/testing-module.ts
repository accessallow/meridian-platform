import { defineModule } from '@meridian/core';

/** The `meridian.testing` module: the test harness. Autoload, so it is never enabled in apps. */
export const testingModule = defineModule({
  id: 'meridian.testing',
  displayName: 'Meridian Testing',
  description: 'Test harness: boot a headless platform with chosen modules.',
  version: '0.1.0',
  activation: 'autoload',
  dependencies: { 'meridian.core': '^0.1.0' },
});
