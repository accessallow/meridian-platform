/*
 * Public API surface of @meridian/options.
 */

export { optionsAction, optionsModule, OptionsSearchProvider } from './lib/options-module';
export {
  isOptionsPanel,
  OPTIONS_FOLDER,
  registerOptionsCategories,
  registerOptionsPanels,
  type OptionsCategoryRegistration,
  type OptionsPanel,
  type OptionsPanelRegistration,
} from './lib/options-registry';
export { OptionsService } from './lib/options-service';
export {
  type OptionsCategory,
  type OptionsDialogData,
  type OptionsPanelInfo,
  type OptionsSource,
} from './lib/options-types';
