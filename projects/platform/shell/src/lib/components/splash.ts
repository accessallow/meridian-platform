import { Component, computed, inject } from '@angular/core';
import { BRANDING } from '../branding';
import { ShellStartup } from '../startup';

/** The branded splash screen with startup progress. */
@Component({
  selector: 'mp-splash',
  template: `
    <div class="splash" [class.lockup]="branding.wordmark">
      @if (branding.splashImage; as image) {
        <img class="image" [src]="image" alt="" />
      }
      @if (branding.wordmark; as wordmark) {
        <div class="words">
          <div class="title">{{ wordmark.title }}</div>
          <div class="subtitle">{{ wordmark.subtitle }}</div>
          <div class="detail">
            <span>{{ detail() }}</span>
            <span>{{ percent() }}%</span>
          </div>
        </div>
      } @else {
        <div class="name">{{ applicationName }}</div>
        @if (branding.tagline || branding.version) {
          <div class="tagline">
            {{ subtitle }}
          </div>
        }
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
      @if (!branding.wordmark) {
        <div class="detail">{{ detail() }}</div>
      }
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
    .lockup {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 10px;
      inline-size: 244px;
      text-align: start;
    }
    .lockup .image {
      flex: none;
      inline-size: 90px;
      max-block-size: none;
    }
    .words {
      flex: 1;
      min-inline-size: 0;
    }
    .title {
      font-size: 27px;
      font-weight: 700;
      line-height: 1.05;
      letter-spacing: -0.01em;
    }
    .subtitle {
      color: var(--mp-color-text-muted);
      font-size: 16px;
      font-weight: 500;
      line-height: 1.25;
    }
    .lockup .detail {
      display: flex;
      justify-content: space-between;
      gap: var(--mp-space-2);
      min-block-size: 0;
      margin-block-start: 6px;
      font-size: 12px;
      line-height: 1.3;
      font-variant-numeric: tabular-nums;
    }
    .lockup .detail span:first-child {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .lockup .bar {
      flex: 0 0 100%;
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
    if (progress.phase === 'modules' && progress.moduleId) {
      // There is room beside the image for the name of a module, but not for whose it is.
      const id = progress.moduleId;
      return `Starting ${this.branding.wordmark ? id.slice(id.indexOf('.') + 1) : id}…`;
    }
    return 'Starting…';
  });
}
