/*
 * Public API surface of @meridian/windows.
 */

export { windowsDebugModule, windowsModule } from './lib/windows-module';
export { provideMeridianWindows } from './lib/provide-windows';
export {
  modeDefinition,
  modeEntry,
  openViewActionId,
  registerView,
  registerViews,
  VIEW_OPENER,
  viewDefinition,
  type ModeRegistration,
  type ViewDefinition,
  type ViewOpener,
  type ViewPersistence,
  type ViewRegistration,
} from './lib/view';
export {
  ViewContext,
  type UndoRedo,
  type ViewLifecycle,
  type ViewStatePart,
  type ViewStatePartHandle,
} from './lib/view-context';
export {
  DEFAULT_ROLE,
  WindowManager,
  type OpenViewOptions,
  type RoleDefinition,
  type ViewInstance,
} from './lib/window-manager';
export {
  addView,
  createLayout,
  dockView,
  ensureModes,
  fallbackMode,
  floatView,
  inTree,
  minimizeView,
  modeOf,
  moveView,
  parseLayout,
  regions,
  removeView,
  ROOT_ID,
  selectView,
  setActive,
  setBounds,
  setMaximized,
  setViewPresentation,
  setViewState,
  setVisibleWeights,
  setWeights,
  sideOf,
  SLIDING_MODES,
  splitWithView,
  visibleTree,
  type Bounds,
  type DockEdge,
  type LayoutNode,
  type ModeArea,
  type ModeDefinition,
  type ModeKind,
  type ModeNode,
  type ModeState,
  type OpenView,
  type Orientation,
  type Region,
  type SplitNode,
  type ViewPresentation,
  type WindowLayout,
} from './lib/layout/layout';
export { WINDOW_ACTIONS } from './lib/window-actions';
export { Workspace } from './lib/components/workspace';
export { Mode } from './lib/components/mode';
export { DockNode } from './lib/components/dock-node';
export { FloatingWindow } from './lib/components/floating-window';
export { Splitter } from './lib/components/splitter';
export { ViewSlot } from './lib/components/view-slot';
export { DockingService, type DropTarget } from './lib/components/docking';
