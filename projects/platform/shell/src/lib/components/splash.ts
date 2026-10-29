import { Component, computed, inject } from '@angular/core';
import { BRANDING } from '../branding';
import { ShellStartup } from '../startup';

/** The branded splash screen with startup progress. */
@Component({
  selector: 'mp-splash',
  template: `
    <div class="splash">
      @if (branding.splashImage; as image) {
        <img class="image" [src]="image" alt="" />
      }
      <div class="name">{{ applicationName }}</div>
      @if (branding.tagline || branding.version) {
        <div class="tagline">
          {{ subtitle }}
        </div>
      }
      <div
        class="bar"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="percent()"
        [attr.aria-label]="'Starting ' + applicationName"
      >
        <div class="fill" [style.inline-size.%]="percent()"></div>
      </div>
      <div class="detail">{{ detail() }}</div>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      block-size: 100%;
    }
    .splash {
      display: grid;
      gap: var(--mp-space-4);
      inline-size: min(360px, 80vw);
      text-align: center;
    }
    .name {
      font-size: 1.6em;
      font-weight: 600;
    }
    .bar {
      block-size: 4px;
      background: var(--mp-color-border);
      border-radius: 2px;
      overflow: hidden;
    }
    .fill {
      block-size: 100%;
      background: var(--mp-color-accent);
      transition: inline-size 120ms linear;
    }
    .image {
      justify-self: center;
      max-inline-size: 100%;
      max-block-size: 120px;
    }
    .tagline {
      color: var(--mp-color-text-muted);
    }
    .detail {
      min-block-size: 1.4em;
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
  `,
})
export class Splash {
  private readonly startup = inject(ShellStartup);
  protected readonly branding = inject(BRANDING);
  protected readonly applicationName = this.branding.applicationName;
  protected readonly subtitle = [this.branding.tagline, this.branding.version]
    .filter((part): part is string => !!part)
    .join(' · ');

  protected readonly percent = computed(() =>
    Math.round((this.startup.progress()?.fraction ?? 0) * 100),
  );

  protected readonly detail = computed(() => {
    const progress = this.startup.progress();
    if (!progress) return 'Starting…';
    if (progress.phase === 'storage') return 'Loading settings…';
    if (progress.phase === 'modules' && progress.moduleId) return `Starting ${progress.moduleId}…`;
    return 'Starting…';
  });
}
