import { registerActions } from '@meridian/actions';
import { defineModule } from '@meridian/core';
import { newAction } from './dialogs-actions';

/**
 * The `meridian.dialogs` module: the dialogs' messages and File › New…. The services
 * (`DialogDisplayer`, `WizardService`) are application-wide injectables.
 */
export const dialogsModule = defineModule({
  id: 'meridian.dialogs',
  displayName: 'Meridian Dialogs',
  description: 'DialogDisplayer, NotifyDescriptor, DialogDescriptor and the wizard framework.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: registerActions(newAction),
});
