import { Component, inject } from '@angular/core';
import { ContributionOutlet, ContributionRegistry, StatusDisplayer } from '@meridian/core';

/**
 * The status bar: transient `StatusDisplayer` text on the left, then contributed widgets from the
 * `StatusBar/Left` and `StatusBar/Right` folders (entries whose instance is a component).
 */
@Component({
  selector: 'mp-status-bar',
  imports: [ContributionOutlet],
  template: `
    <div class="text" role="status" aria-live="polite">{{ status.text() }}</div>
    <div class="widgets left">
      @for (entry of left(); track entry.path) {
        <mp-contribution-outlet [entry]="entry" />
      }
    </div>
    <div class="widgets right">
      @for (entry of right(); track entry.path) {
        <mp-contribution-outlet [entry]="entry" />
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--mp-space-4);
      min-block-size: 22px;
      padding-inline: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
      color: var(--mp-color-text-muted);
      background: var(--mp-color-chrome);
      border-block-start: 1px solid var(--mp-color-border);
    }
    .text {
      flex: 1;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .widgets {
      display: flex;
      align-items: center;
      gap: var(--mp-space-3);
    }
  `,
  host: { role: 'contentinfo' },
})
export class StatusBar {
  private readonly registry = inject(ContributionRegistry);
  protected readonly status = inject(StatusDisplayer);
  protected readonly left = this.registry.folder('StatusBar/Left').entries;
  protected readonly right = this.registry.folder('StatusBar/Right').entries;
}
