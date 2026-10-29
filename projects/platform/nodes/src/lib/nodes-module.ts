import { defineModule } from '@meridian/core';

/** The `meridian.nodes` module. */
export const nodesModule = defineModule({
  id: 'meridian.nodes',
  displayName: 'Meridian Nodes',
  description: 'Node API, ChildFactory, FilterNode, BeanNode.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.actions': '^0.1.0',
  },
});
