import { CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, computed, inject, signal } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { IconButton } from '@meridian/ui';
import { ProgressHandle } from './progress-handle';
import { ProgressService } from './progress-service';

const POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
];

/**
 * The status bar's progress indicator: the latest running task with its progress bar and a
 * count of the others. Clicking it lists every running task, each with its own Cancel button.
 */
@Component({
  selector: 'mp-progress-indicator',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus, IconButton],
  template: `
    @if (latest(); as task) {
      <button
        type="button"
        class="summary"
        cdkOverlayOrigin
        #origin="cdkOverlayOrigin"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="summary()"
        [title]="summary()"
        (click)="open.set(!open())"
      >
        <span class="name">{{ name(task) }}</span>
        <progress max="1" [attr.value]="task.fraction()" aria-hidden="true"></progress>
        @if (tasks().length > 1) {
          <span class="more">+{{ tasks().length - 1 }}</span>
        }
      </button>
      @if (task.cancellable) {
        <button
          mpIconButton
          type="button"
          icon="stop"
          [size]="14"
          [label]="cancelLabel(task)"
          (click)="task.cancel()"
        ></button>
      }
      <ng-template
        cdkConnectedOverlay
        [cdkConnectedOverlayOrigin]="origin"
        [cdkConnectedOverlayOpen]="open()"
        [cdkConnectedOverlayPositions]="positions"
        (overlayOutsideClick)="onOutsideClick($event, origin)"
        (overlayKeydown)="onKeydown($event, origin)"
        (detach)="open.set(false)"
      >
        <div
          class="popup"
          role="dialog"
          [attr.aria-label]="text('meridian.progress.tasks')"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
        >
          <h2>{{ text('meridian.progress.tasks') }}</h2>
          <ul>
            @for (item of tasks(); track item.id) {
              <li>
                <div class="row">
                  <span class="name">{{ name(item) }}</span>
                  <span class="percent">{{ percent(item) }}</span>
                  @if (item.cancellable) {
                    <button
                      mpIconButton
                      type="button"
                      icon="stop"
                      [size]="14"
                      [label]="cancelLabel(item)"
                      (click)="item.cancel()"
                    ></button>
                  }
                </div>
                <progress
                  max="1"
                  [attr.value]="item.fraction()"
                  [attr.aria-label]="name(item)"
                ></progress>
                @if (format(item.message()); as message) {
                  <div class="message">{{ message }}</div>
                }
              </li>
            }
          </ul>
        </div>
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-1);
    }
    .summary {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
      max-inline-size: 320px;
      padding: 0 var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: transparent;
      border: 0;
      border-radius: var(--mp-radius);
    }
    .summary:hover {
      background: var(--mp-color-hover);
    }
    .name {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    progress {
      inline-size: 100px;
      block-size: 8px;
      accent-color: var(--mp-color-accent);
    }
    .more {
      color: var(--mp-color-text-muted);
    }
    .popup {
      inline-size: 320px;
      max-block-size: 50vh;
      overflow: auto;
      padding: var(--mp-space-3);
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    h2 {
      margin: 0 0 var(--mp-space-3);
      font-size: inherit;
      font-weight: 600;
    }
    ul {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    .row .name {
      flex: 1;
    }
    li progress {
      inline-size: 100%;
    }
    .percent,
    .message {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
  `,
})
export class ProgressIndicator {
  private readonly i18n = inject(I18nService);
  protected readonly tasks = inject(ProgressService).tasks;
  protected readonly positions = POSITIONS;
  /** Whether the task list is open. */
  readonly open = signal(false);

  protected readonly latest = computed(() => this.tasks().at(-1) ?? null);

  protected readonly summary = computed(() => {
    const task = this.latest();
    if (!task) return '';
    const others = this.tasks().length - 1;
    const percent = this.percent(task);
    const label = this.i18n.format(
      msg('meridian.progress.summary', { name: this.name(task), others }),
    );
    return percent ? `${label} ${percent}` : label;
  });

  protected name(task: ProgressHandle): string {
    return this.i18n.format(task.displayName());
  }

  protected format(ref: Parameters<I18nService['format']>[0]): string {
    return this.i18n.format(ref);
  }

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected percent(task: ProgressHandle): string {
    const fraction = task.fraction();
    return fraction === null ? '' : `${String(Math.round(fraction * 100))}%`;
  }

  protected cancelLabel(task: ProgressHandle): string {
    return this.i18n.format(msg('meridian.progress.cancel', { name: this.name(task) }));
  }

  /** Closes on a click outside, except on the button, which toggles by itself. */
  protected onOutsideClick(event: MouseEvent, origin: CdkOverlayOrigin): void {
    const button = origin.elementRef.nativeElement as HTMLElement;
    if (event.target instanceof Node && button.contains(event.target)) return;
    this.open.set(false);
  }

  protected onKeydown(event: KeyboardEvent, origin: CdkOverlayOrigin): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    this.open.set(false);
    (origin.elementRef.nativeElement as HTMLElement).focus();
  }
}
