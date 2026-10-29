import {
  afterNextRender,
  EnvironmentInjector,
  inject,
  Injectable,
  Signal,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  I18nService,
  LogService,
  MeridianPlatform,
  StartupProgress,
  StartupReport,
} from '@meridian/core';
import { WindowManager } from '@meridian/windows';
import { BRANDING } from './branding';

/** Where startup is. */
export type StartupState = 'starting' | 'ready' | 'failed';

/**
 * Runs the startup sequence: apply branding, start the platform (resolve modules, load messages,
 * `activate`) while the splash shows progress, restore the window layout, then show the main
 * window and call `onShowing`.
 */
@Injectable()
export class ShellStartup {
  private readonly platform = inject(MeridianPlatform);
  private readonly i18n = inject(I18nService);
  private readonly title = inject(Title);
  private readonly branding = inject(BRANDING);
  private readonly injector = inject(EnvironmentInjector);
  private readonly windows = inject(WindowManager);
  private readonly logger = inject(LogService).forSource('meridian.shell');
  private readonly currentState = signal<StartupState>('starting');
  private readonly currentProgress = signal<StartupProgress | null>(null);
  private readonly failure = signal<string | null>(null);

  readonly state: Signal<StartupState> = this.currentState.asReadonly();
  readonly progress: Signal<StartupProgress | null> = this.currentProgress.asReadonly();
  /** Why startup failed. */
  readonly error: Signal<string | null> = this.failure.asReadonly();

  /** Starts the application. Resolves with the report, or `null` if startup failed. */
  async start(): Promise<StartupReport | null> {
    try {
      if (this.branding.messages) this.i18n.setOverrides(this.branding.messages);
      this.title.setTitle(this.branding.applicationName);
      const report = await this.platform.start((progress) => {
        this.currentProgress.set(progress);
      });
      await this.windows.restore();
      this.currentState.set('ready');
      afterNextRender(
        () => {
          this.platform.markShowing();
        },
        { injector: this.injector },
      );
      return report;
    } catch (error) {
      this.logger.error('Startup failed.', error);
      this.failure.set(error instanceof Error ? error.message : String(error));
      this.currentState.set('failed');
      return null;
    }
  }
}
