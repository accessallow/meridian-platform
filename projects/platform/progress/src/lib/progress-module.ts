import { defineModule } from '@meridian/core';

/** The `meridian.progress` module. */
export const progressModule = defineModule({
  id: 'meridian.progress',
  displayName: 'Meridian Progress',
  description: 'Progress handles and the TaskRunner.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
  },
});
