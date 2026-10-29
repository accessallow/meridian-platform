import { defineModule } from '@meridian/core';

/** The `meridian.explorer` module. */
export const explorerModule = defineModule({
  id: 'meridian.explorer',
  displayName: 'Meridian Explorer',
  description: 'ExplorerManager, tree/outline/list/icon/choice views, property sheet, navigator.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
});
