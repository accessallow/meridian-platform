import { defineModule } from '@meridian/core';

/** The `meridian.ui` module. */
export const uiModule = defineModule({
  id: 'meridian.ui',
  displayName: 'Meridian Ui',
  description:
    'Themeable widget kit on the Angular CDK: design tokens, buttons, inputs, splitters, tabs, icons.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
  },
});
