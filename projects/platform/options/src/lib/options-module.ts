import { defineModule } from '@meridian/core';

/** The `meridian.options` module. */
export const optionsModule = defineModule({
  id: 'meridian.options',
  displayName: 'Meridian Options',
  description: 'Options dialog and preferences.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
  },
});
