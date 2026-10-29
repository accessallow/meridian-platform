import { defineModule } from '@meridian/core';

/** The `meridian.plugins` module. */
export const pluginsModule = defineModule({
  id: 'meridian.plugins',
  displayName: 'Meridian Plugins',
  description: 'Plugin catalogue, federation loader, Plugin Manager UI.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
  },
});
