/*
 * Public API surface of @meridian/shell.
 */

export { shellModule } from './lib/shell-module';
export {
  bootstrapMeridian,
  provideMeridianShell,
  shellModules,
  type MeridianBootstrapOptions,
} from './lib/bootstrap';
export { BRANDING, PLUGIN_CATALOGS, type Branding } from './lib/branding';
export { MeridianErrorHandler } from './lib/error-handler';
export { ShellStartup, type StartupState } from './lib/startup';
export { ShellUi } from './lib/shell-ui';
export { ToolbarsService, type ToolbarInfo, type ToolbarItemInfo } from './lib/toolbars';
export {
  aboutAction,
  commandPaletteAction,
  customizeToolbarsAction,
  exitAction,
  keyboardShortcutsAction,
  quickSearchAction,
  resetToolbarsAction,
  SHELL_ACTIONS,
  toolbarsAction,
} from './lib/shell-actions';
export { MainWindow } from './lib/components/main-window';
export { Menubar } from './lib/components/menubar';
export { ToolbarArea } from './lib/components/toolbar-area';
export { StatusBar } from './lib/components/status-bar';
export { QuickSearchBox } from './lib/components/quick-search-box';
export {
  CommandPalette,
  type CommandPaletteData,
  type CommandPaletteMode,
} from './lib/components/command-palette';
export { Splash } from './lib/components/splash';
