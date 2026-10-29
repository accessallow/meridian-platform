import { defineModule } from '@meridian/core';

/** The `meridian.actions` module. */
export const actionsModule = defineModule({
  id: 'meridian.actions',
  displayName: 'Meridian Actions',
  description: 'Action registry, context-aware and callback actions, keybindings, presenters.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
  },
});
