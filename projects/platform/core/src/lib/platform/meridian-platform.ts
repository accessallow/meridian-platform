import {
  DestroyRef,
  DOCUMENT,
  EnvironmentProviders,
  inject,
  Injectable,
  InjectionToken,
  makeEnvironmentProviders,
  Signal,
  signal,
} from '@angular/core';
import { I18N_OPTIONS, I18nService } from '../i18n/i18n-service';
import { EXIT_HANDLER, LifecycleManager } from '../lifecycle/lifecycle-manager';
import { StatusDisplayer } from '../lifecycle/status-displayer';
import { LOG_OPTIONS, LogLevel, LogService, LogSink } from '../logging/log-service';
import { GlobalContext } from '../lookup/global-context';
import { DefaultLookup } from '../module/default-lookup';
import { ModuleDescriptor } from '../module/module-descriptor';
import { ModuleManager } from '../module/module-manager';
import { ModuleDiagnostic } from '../module/resolver';
import { PreferencesService } from '../preferences/preferences';
import { ContributionRegistry } from '../registry/contribution-registry';
import { defaultStorage } from '../storage/indexed-db-storage';
import { StorageService } from '../storage/storage-service';

/** How to boot a Meridian platform. */
export interface PlatformOptions {
  /** Statically bundled modules. */
  readonly modules: readonly ModuleDescriptor[];
  /** Persistence. Default: IndexedDB database `'meridian'` (memory where IndexedDB is missing). */
  readonly storage?: StorageService;
  /** Initial locale. Default: {@link PlatformOptions.defaultLocale}. */
  readonly locale?: string;
  /** Last-resort locale for messages. Default `'en'`. */
  readonly defaultLocale?: string;
  /** Turns on developer tools such as the contribution inspector. */
  readonly debug?: boolean;
  /** Minimum log level. Default `'info'`. */
  readonly logLevel?: LogLevel;
  /** Log sinks. Default: the console. */
  readonly logSinks?: readonly LogSink[];
  /** Ask before closing the tab while there are unsaved changes. Default `true`. */
  readonly unloadGuard?: boolean;
  /** Called after a successful exit. */
  readonly onExit?: () => void | Promise<void>;
}

/** The options the platform was booted with. */
export const PLATFORM_OPTIONS = new InjectionToken<PlatformOptions>('PLATFORM_OPTIONS');

/** Startup steps, reported to the splash screen. */
export type StartupPhase = 'storage' | 'modules' | 'done';

/** Startup progress. */
export interface StartupProgress {
  readonly phase: StartupPhase;
  /** 0 to 1. */
  readonly fraction: number;
  /** The module being enabled, during the `modules` phase. */
  readonly moduleId?: string;
}

/** What startup did. */
export interface StartupReport {
  readonly enabled: readonly string[];
  readonly failed: readonly string[];
  readonly diagnostics: readonly ModuleDiagnostic[];
  readonly durationMs: number;
}

/**
 * The Meridian runtime container: one object that owns the module system, the default lookup,
 * the registry, the global context, lifecycle, storage, i18n, logging and preferences.
 *
 * `start()` loads persisted state, installs the configured modules, resolves them and enables
 * them (each module loads its messages and runs `activate`). The shell then restores the window
 * layout, shows the main window and calls {@link MeridianPlatform.markShowing}.
 */
@Injectable()
export class MeridianPlatform {
  private readonly options = inject(PLATFORM_OPTIONS);
  private readonly startedState = signal(false);
  private readonly showingState = signal(false);

  readonly modules = inject(ModuleManager);
  readonly lookup = inject(DefaultLookup);
  readonly registry = inject(ContributionRegistry);
  readonly globalContext = inject(GlobalContext);
  readonly lifecycle = inject(LifecycleManager);
  readonly storage = inject(StorageService);
  readonly i18n = inject(I18nService);
  readonly log = inject(LogService);
  readonly preferences = inject(PreferencesService);
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly logger = this.log.forSource('meridian.platform');

  /** Whether developer tools are on. */
  readonly debug = this.options.debug ?? false;

  /** Whether `start()` has finished. */
  readonly started: Signal<boolean> = this.startedState.asReadonly();

  /** Whether the main window is showing. */
  readonly showing: Signal<boolean> = this.showingState.asReadonly();

  /** Boots the platform. Call once. */
  async start(onProgress?: (progress: StartupProgress) => void): Promise<StartupReport> {
    if (this.startedState()) throw new Error('The Meridian platform has already been started.');
    const begin = performance.now();
    onProgress?.({ phase: 'storage', fraction: 0 });
    await Promise.all([this.registry.overlay.load(), this.modules.loadOverrides()]);

    this.modules.install(...this.options.modules);
    const result = await this.modules.refresh({
      onProgress: (done, total, moduleId) => {
        onProgress?.({ phase: 'modules', fraction: total === 0 ? 1 : done / total, moduleId });
      },
    });

    const window = this.document?.defaultView;
    if ((this.options.unloadGuard ?? true) && window) {
      const remove = this.lifecycle.installUnloadGuard(window);
      this.destroyRef.onDestroy(remove);
    }
    this.startedState.set(true);
    onProgress?.({ phase: 'done', fraction: 1 });
    const report: StartupReport = {
      enabled: this.modules.enabled(),
      failed: result.failed,
      diagnostics: result.diagnostics,
      durationMs: performance.now() - begin,
    };
    for (const d of report.diagnostics)
      this.logger[d.severity === 'error' ? 'error' : 'warn'](d.message);
    this.logger.info(
      `Started ${String(report.enabled.length)} module(s) in ${report.durationMs.toFixed(0)} ms.`,
    );
    return report;
  }

  /** Tells modules the main window is visible (`@OnShowing`). Called by the shell. */
  markShowing(): void {
    this.showingState.set(true);
    this.modules.notifyShowing();
  }
}

/** Provides a Meridian platform. Call `MeridianPlatform.start()` to boot it. */
export function provideMeridianPlatform(options: PlatformOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: PLATFORM_OPTIONS, useValue: options },
    { provide: StorageService, useFactory: () => options.storage ?? defaultStorage('meridian') },
    {
      provide: LOG_OPTIONS,
      useValue: {
        ...(options.logLevel ? { level: options.logLevel } : {}),
        ...(options.logSinks ? { sinks: options.logSinks } : {}),
      },
    },
    {
      provide: I18N_OPTIONS,
      useValue: {
        ...(options.locale ? { locale: options.locale } : {}),
        ...(options.defaultLocale ? { defaultLocale: options.defaultLocale } : {}),
      },
    },
    { provide: EXIT_HANDLER, useValue: options.onExit ?? (() => undefined) },
    LogService,
    I18nService,
    PreferencesService,
    ContributionRegistry,
    DefaultLookup,
    GlobalContext,
    ModuleManager,
    LifecycleManager,
    StatusDisplayer,
    MeridianPlatform,
  ]);
}
