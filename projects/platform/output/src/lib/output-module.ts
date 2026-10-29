import { defineModule } from '@meridian/core';

/** The `meridian.output` module. */
export const outputModule = defineModule({
  id: 'meridian.output',
  displayName: 'Meridian Output',
  description: 'Output window: IO tabs, writers, hyperlinks.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
});
