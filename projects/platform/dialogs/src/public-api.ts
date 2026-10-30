/*
 * Public API surface of @meridian/dialogs.
 */

export { dialogsModule } from './lib/dialogs-module';
export { newAction } from './lib/dialogs-actions';
export {
  acceptsDialog,
  ConfirmationDescriptor,
  DialogDescriptor,
  InputLineDescriptor,
  MessageDescriptor,
  NotifyDescriptor,
  type ConfirmationOptions,
  type DialogOption,
  type DialogOptions,
  type DialogResult,
  type InputLineOptions,
  type MessageType,
  type NotifyOptions,
  type OptionType,
} from './lib/notify-descriptor';
export { DialogDisplayer } from './lib/dialog-displayer';
export { DialogMnemonics, MnemonicButton } from './lib/mnemonics';
export {
  WizardDescriptor,
  WizardPanelContext,
  type WizardOptions,
  type WizardPanel,
  type WizardProgress,
  type WizardStep,
} from './lib/wizard';
export {
  registerTemplates,
  registerWizards,
  templateCategory,
  TEMPLATES_FOLDER,
  WizardService,
  WIZARDS_FOLDER,
  type TemplateRegistration,
  type WizardFactory,
  type WizardRegistration,
} from './lib/templates';
export {
  TemplateChooser,
  type TemplateCategory,
  type TemplateSource,
} from './lib/template-chooser';
