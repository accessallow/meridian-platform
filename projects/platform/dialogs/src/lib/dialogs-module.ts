import { defineModule } from '@meridian/core';

/** The `meridian.dialogs` module. */
export const dialogsModule = defineModule({
  id: 'meridian.dialogs',
  displayName: 'Meridian Dialogs',
  description: 'DialogDisplayer, NotifyDescriptor, DialogDescriptor and the wizard framework.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
  },
});
