/*
 * Public API surface of @meridian/explorer.
 */

export { explorerModule } from './lib/explorer-module';
export {
  ExplorerManager,
  explorerLookup,
  type ExplorerViewHandle,
  type SelectionVeto,
} from './lib/explorer-manager';
export { NodeActions } from './lib/node-actions';
export { TreeView } from './lib/views/tree-view';
export {
  OutlineView,
  sortNodes,
  TREE_COLUMN,
  type OutlineColumn,
  type OutlineSort,
} from './lib/views/outline-view';
export { ListView } from './lib/views/list-view';
export { IconView } from './lib/views/icon-view';
export { ChoiceView } from './lib/views/choice-view';
export { NodeLabel } from './lib/views/node-label';
export { PropertySheet, type PropertySheetSort } from './lib/property-sheet/property-sheet';
export {
  PROPERTY_EDITORS_FOLDER,
  PropertyEditorRegistry,
  propertyEditors,
  type PropertyEditorContext,
  type PropertyEditorLoader,
} from './lib/property-sheet/property-editor';
export {
  NAVIGATOR_PANELS_FOLDER,
  navigatorPanels,
  type NavigatorPanelRegistration,
} from './lib/standard-views/navigator';
