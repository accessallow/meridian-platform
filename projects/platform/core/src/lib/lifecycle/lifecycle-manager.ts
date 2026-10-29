import { inject, Injectable, InjectionToken, Signal, signal } from '@angular/core';
import { LogService } from '../logging/log-service';
import { capability } from '../lookup/lookup';
import { DefaultLookup } from '../module/default-lookup';
import { ModuleManager } from '../module/module-manager';

/**
 * Something that may stop the application from exiting, typically because of unsaved work.
 * Register one as a service under the {@link ExitGuard} token; the `SavableRegistry` does.
 */
export interface ExitGuard {
  /** Asked when the user exits. May ask the user, for example "Save changes?". */
  canExit(): boolean | Promise<boolean>;
  /**
   * Answered synchronously when the browser tab is closed or reloaded, where nothing can be
   * awaited. `true` makes the browser show its "Leave site?" prompt.
   */
  hasUnsavedChanges?(): boolean;
}

/** Lookup key for {@link ExitGuard} services. */
export const ExitGuard = capability<ExitGuard>('meridian.ExitGuard');

/**
 * Work the shell awaits after the modules are activated and before it restores the window
 * layout, for example reinstalling plugins whose views the layout contains. Register one as a
 * service under the {@link StartupTask} token.
 */
export interface StartupTask {
  run(): Promise<void>;
}

/** Lookup key for {@link StartupTask} services. */
export const StartupTask = capability<StartupTask>('meridian.StartupTask');

/** The plugin catalogue URLs the application allows (`bootstrapMeridian({ catalogs })`). */
export const PLUGIN_CATALOGS = new InjectionToken<readonly string[]>('PLUGIN_CATALOGS', {
  factory: () => [],
});

/** Called after a successful exit, for example to show a "You can close this tab" screen. */
export const EXIT_HANDLER = new InjectionToken<() => void | Promise<void>>('EXIT_HANDLER', {
  factory: () => () => undefined,
});

/** The parts of `window` the unload guard uses. */
export type UnloadTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/**
 * Application exit: the `LifecycleManager` equivalent. `exit()` asks every enabled module's
 * `canExit`, then every {@link ExitGuard}, and only then disables all modules.
 */
@Injectable()
export class LifecycleManager {
  private readonly modules = inject(ModuleManager);
  private readonly lookup = inject(DefaultLookup);
  private readonly onExit = inject(EXIT_HANDLER);
  private readonly logger = inject(LogService).forSource('meridian.lifecycle');
  private readonly exitingState = signal(false);
  private readonly exitedState = signal(false);

  /** Whether an exit is being negotiated. */
  readonly exiting: Signal<boolean> = this.exitingState.asReadonly();

  /** Whether the application has exited. */
  readonly exited: Signal<boolean> = this.exitedState.asReadonly();

  /**
   * Exits the application if no module and no exit guard vetoes it.
   * Resolves to whether the application exited.
   */
  async exit(): Promise<boolean> {
    if (this.exitingState() || this.exitedState()) return false;
    this.exitingState.set(true);
    try {
      if (!(await this.modules.canExit())) return false;
      for (const guard of this.lookup.lookupAll(ExitGuard)) {
        if (!(await guard.canExit())) {
          this.logger.info('An exit guard vetoed the exit.');
          return false;
        }
      }
      await this.modules.shutdown();
      this.exitedState.set(true);
      await this.onExit();
      return true;
    } finally {
      this.exitingState.set(false);
    }
  }

  /** Whether any exit guard reports unsaved changes. */
  hasUnsavedChanges(): boolean {
    return this.lookup.lookupAll(ExitGuard).some((guard) => guard.hasUnsavedChanges?.() ?? false);
  }

  /**
   * Makes the browser ask before the tab is closed or reloaded while there are unsaved changes.
   * Returns a function that removes the guard.
   */
  installUnloadGuard(target: UnloadTarget): () => void {
    const listener = (event: BeforeUnloadEvent) => {
      if (this.exitedState() || !this.hasUnsavedChanges()) return;
      event.preventDefault();
    };
    target.addEventListener('beforeunload', listener);
    return () => {
      target.removeEventListener('beforeunload', listener);
    };
  }
}
