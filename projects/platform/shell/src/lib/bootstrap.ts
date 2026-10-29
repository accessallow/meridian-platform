import {
  ApplicationRef,
  EnvironmentProviders,
  ErrorHandler,
  makeEnvironmentProviders,
  Provider,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { actionsModule, KeybindingOptions, provideMeridianActions } from '@meridian/actions';
import {
  coreModule,
  ModuleDescriptor,
  PlatformOptions,
  PLUGIN_CATALOGS,
  provideMeridianPlatform,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { notificationsModule } from '@meridian/notifications';
import { progressModule } from '@meridian/progress';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsDebugModule, windowsModule } from '@meridian/windows';
import { Branding, BRANDING } from './branding';
import { MainWindow } from './components/main-window';
import { MeridianErrorHandler } from './error-handler';
import { ShellUi } from './shell-ui';
import { shellModule } from './shell-module';
import { ShellStartup } from './startup';
import { ToolbarsService } from './toolbars';

/** The shell and the platform modules it needs. {@link bootstrapMeridian} always installs them. */
export const shellModules: readonly ModuleDescriptor[] = [
  coreModule,
  uiModule,
  actionsModule,
  windowsModule,
  dialogsModule,
  progressModule,
  notificationsModule,
  shellModule,
];

/** How to start a Meridian application. */
export interface MeridianBootstrapOptions extends Partial<Omit<PlatformOptions, 'modules'>> {
  /** The application's own statically bundled modules. The shell's modules are added. */
  readonly modules?: readonly ModuleDescriptor[];
  readonly branding?: Branding;
  /** Allowed plugin catalogue URLs (used from Phase 8). */
  readonly catalogs?: readonly string[];
  readonly keybindings?: KeybindingOptions;
  /** Extra application-level providers. */
  readonly providers?: readonly (Provider | EnvironmentProviders)[];
}

/**
 * Provides everything a Meridian application needs: the platform (with the shell's modules plus
 * the application's), the action services, the window system, the shell services and the global
 * error handler. With `debug: true` the developer tools module is added. An application module
 * with the same id as a shell module replaces it.
 */
export function provideMeridianShell(options: MeridianBootstrapOptions = {}): EnvironmentProviders {
  const {
    modules = [],
    branding,
    catalogs = [],
    keybindings,
    providers = [],
    ...platformOptions
  } = options;
  const byId = new Map<string, ModuleDescriptor>();
  const tools = platformOptions.debug ? [windowsDebugModule] : [];
  for (const module of [...shellModules, ...tools, ...modules]) byId.set(module.id, module);
  return makeEnvironmentProviders([
    provideBrowserGlobalErrorListeners(),
    provideMeridianPlatform({ ...platformOptions, modules: [...byId.values()] }),
    provideMeridianActions(keybindings),
    provideMeridianWindows(),
    { provide: ErrorHandler, useClass: MeridianErrorHandler },
    { provide: BRANDING, useValue: branding ?? { applicationName: 'Meridian' } },
    { provide: PLUGIN_CATALOGS, useValue: catalogs },
    ShellStartup,
    ShellUi,
    ToolbarsService,
    ...providers,
  ]);
}

/**
 * Starts a Meridian application: renders the main window (showing the splash screen), boots the
 * platform and shows the workbench.
 *
 * @example
 * bootstrapMeridian({
 *   branding: { applicationName: 'Meridian CRM Studio' },
 *   modules: [crmModelModule, crmExplorerModule],
 *   storage: indexedDbStorage('crm-studio'),
 * });
 */
export async function bootstrapMeridian(
  options: MeridianBootstrapOptions = {},
): Promise<ApplicationRef> {
  const app = await bootstrapApplication(MainWindow, {
    providers: [provideMeridianShell(options)],
  });
  await app.injector.get(ShellStartup).start();
  return app;
}
