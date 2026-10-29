import { defineModule } from '@meridian/core';

/** The `meridian.shell` module. */
export const shellModule = defineModule({
  id: 'meridian.shell',
  displayName: 'Meridian Shell',
  description: 'Main window (menubar, toolbars, status bar, quick search) and bootstrapMeridian.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.notifications': '^0.1.0',
  },
});
