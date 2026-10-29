import { defineModule } from '@meridian/core';

/** The `meridian.resources` module. */
export const resourcesModule = defineModule({
  id: 'meridian.resources',
  displayName: 'Meridian Resources',
  description: 'Virtual file system, DataObjects, MIME registry, MultiView, savables, undo/redo.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.nodes': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
});
