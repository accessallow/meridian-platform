/*
 * Public API surface of @meridian/actions.
 */

export { actionsModule } from './lib/actions-module';
export { provideMeridianActions } from './lib/provide-actions';
export {
  ACTION_INSTANCE_OF,
  actionPath,
  defineAction,
  defineCallbackAction,
  isActionDefinition,
  registerActions,
  separator,
  submenu,
  type ActionContext,
  type ActionDefinition,
  type ActionEnvironment,
  type ActionReference,
  type CallbackAction,
  type Cardinality,
  type ContextAction,
  type DynamicMenuItem,
  type PresenterLoader,
} from './lib/action';
export { ActionMap, GlobalActionMap, type ActionHandler } from './lib/action-map';
export { ActionService, type ActionState, type RegisteredAction } from './lib/action-service';
export { CALLBACK_ACTIONS, CallbackKeys } from './lib/callback-actions';
export {
  formatKeySequence,
  isMacPlatform,
  keyStrokeFromEvent,
  parseKeySequence,
  parseKeyStroke,
  RESERVED_KEY_STROKES,
} from './lib/keys/keystroke';
export {
  DEFAULT_KEYMAP,
  KEY_SCOPE_ATTRIBUTE,
  KEYBINDING_OPTIONS,
  KeybindingService,
  KeyScope,
  type KeyBinding,
  type KeybindingOptions,
  type KeymapProfile,
} from './lib/keys/keybinding-service';
export { fuzzyMatch, type FuzzyMatch } from './lib/quick-search/fuzzy';
export {
  quickSearchProvider,
  QuickSearchProvider,
  QuickSearchService,
  type QuickSearchGroup,
  type QuickSearchItem,
  type QuickSearchOptions,
} from './lib/quick-search/quick-search';
export {
  MenuModel,
  toMenuItems,
  withoutStraySeparators,
  type ActionMenuItem,
  type CommandMenuItem,
  type MenuItem,
  type MenuSurface,
  type PresenterMenuItem,
  type SeparatorMenuItem,
  type SubmenuMenuItem,
} from './lib/presenters/menu-model';
export { MnemonicLabelText, parseMnemonic, type MnemonicLabel } from './lib/presenters/mnemonic';
export { ActionMenu } from './lib/presenters/action-menu';
export { ActionToolbar, TOOLBAR_ITEM_ATTRIBUTE } from './lib/presenters/action-toolbar';
export { PresenterOutlet } from './lib/presenters/presenter-outlet';
export {
  ContextMenuService,
  ContextMenuTrigger,
  type ContextMenuOptions,
  type ContextMenuSource,
} from './lib/presenters/context-menu';
