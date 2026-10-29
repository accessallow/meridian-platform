import { defineModule } from '@meridian/core';

/** The `meridian.windows` module. */
export const windowsModule = defineModule({
  id: 'meridian.windows',
  displayName: 'Meridian Windows',
  description: 'Window system: views, modes, layout, groups, roles, persistence.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
  },
});
