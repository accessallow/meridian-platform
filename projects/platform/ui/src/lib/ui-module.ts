import { defineModule } from '@meridian/core';
import { BUILTIN_ICON_ENTRIES } from './icons/builtin-icons';

/** The `meridian.ui` module: design tokens, icons and the base widget kit. */
export const uiModule = defineModule({
  id: 'meridian.ui',
  displayName: 'Meridian UI',
  description:
    'Themeable widget kit on the Angular CDK: design tokens, buttons, inputs, splitters, tabs, icons.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
  },
  layer: { Icons: BUILTIN_ICON_ENTRIES },
});
