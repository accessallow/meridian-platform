import {
  afterNextRender,
  EnvironmentInjector,
  inject,
  Injectable,
  Signal,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title } from '@angular/platform-browser';
import {
  ContributionRegistry,
  DefaultLookup,
  I18nService,
  LogService,
  MeridianPlatform,
  StartupProgress,
  StartupReport,
  StartupTask,
  StatusDisplayer,
  StorageService,
} from '@meridian/core';
import { ThemeService } from '@meridian/ui';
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
  private readonly registry = inject(ContributionRegistry);
  private readonly lookup = inject(DefaultLookup);
  private readonly storage = inject(StorageService);
  private readonly status = inject(StatusDisplayer);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  private readonly logger = inject(LogService).forSource('meridian.shell');
  private readonly currentState = signal<StartupState>('starting');
  private readonly currentProgress = signal<StartupProgress | null>(null);
  private readonly failure = signal<string | null>(null);

  readonly state: Signal<StartupState> = this.currentState.asReadonly();
  readonly progress: Signal<StartupProgress | null> = this.currentProgress.asReadonly();
  /** Why startup failed. */
  readonly error: Signal<string | null> = this.failure.asReadonly();

  /**
   * Applies the branding that does not need the modules: message overrides, the title, the
   * favicon and the design tokens.
   */
  private applyBranding(): void {
    const branding = this.branding;
    if (branding.messages) this.i18n.setOverrides(branding.messages);
    this.title.setTitle(branding.applicationName);
    if (branding.tokens) this.theme.setBrandTokens(branding.tokens);
    if (branding.favicon) {
      const existing = this.document.head.querySelector<HTMLLinkElement>('link[rel~="icon"]');
      const link = existing ?? this.document.createElement('link');
      link.rel = 'icon';
      link.href = branding.favicon;
      if (!existing) this.document.head.appendChild(link);
    }
  }

  /** Starts the application. Resolves with the report, or `null` if startup failed. */
  async start(): Promise<StartupReport | null> {
    try {
      this.applyBranding();
      const report = await this.platform.start((progress) => {
        this.currentProgress.set(progress);
      });
      const icons = Object.entries(this.branding.icons ?? {});
      if (icons.length) {
        // Added after the modules, so the branding's icons win.
        this.registry.addLayer('branding', {
          Icons: icons.map(([id, icon]) => ({ id, attrs: { ...icon } })),
        });
      }
      const unavailable = this.storage.unavailable;
      if (unavailable) {
        this.logger.warn(`Settings are not saved in this session: ${unavailable}`);
        this.status.setText(
          'Settings could not be loaded. Changes in this session will not be saved.',
          { clearAfterMs: 20_000 },
        );
      }
      for (const task of this.lookup.lookupAll(StartupTask)) {
        try {
          await task.run();
        } catch (error) {
          this.logger.error('A startup task failed.', error);
        }
      }
      await this.windows.restore();
      this.currentState.set('ready');
      // For performance measurements: the time from navigation to a usable workbench.
      globalThis.performance.mark('meridian:ready');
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
