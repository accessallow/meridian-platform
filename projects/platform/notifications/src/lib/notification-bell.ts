import { CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, computed, inject } from '@angular/core';
import { I18nService, LogService, MessageRef, msg } from '@meridian/core';
import { Button, Icon, IconButton } from '@meridian/ui';
import {
  Notification,
  NotificationAction,
  NotificationCategory,
  NotificationService,
} from './notification-service';

const POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
];

const ICONS: Readonly<Record<NotificationCategory, string>> = {
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'error',
};

/**
 * The status bar's notification bell with its unread count. It opens the notification centre
 * (the history, with each notification's actions and details) and shows the balloons above
 * the status bar. Balloons stay while the pointer or focus is on them.
 */
@Component({
  selector: 'mp-notification-bell',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus, Button, Icon, IconButton],
  template: `
    <button
      type="button"
      class="bell"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      aria-haspopup="dialog"
      [attr.aria-expanded]="service.centreOpen()"
      [attr.aria-label]="label()"
      [title]="label()"
      (click)="service.setCentreOpen(!service.centreOpen())"
    >
      <mp-icon name="bell" [size]="14" />
      @if (service.unread(); as unread) {
        <!-- The count is drawn by CSS, so the visible text matches the accessible name. -->
        <span class="badge" aria-hidden="true" [attr.data-count]="unread"></span>
      }
    </button>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="service.centreOpen()"
      [cdkConnectedOverlayPositions]="positions"
      (overlayOutsideClick)="onOutsideClick($event, origin)"
      (overlayKeydown)="onKeydown($event, origin)"
      (detach)="close()"
    >
      <div
        class="centre"
        role="dialog"
        [attr.aria-label]="text('meridian.notifications.title')"
        cdkTrapFocus
        [cdkTrapFocusAutoCapture]="true"
      >
        <div class="header">
          <h2>{{ text('meridian.notifications.title') }}</h2>
          <button
            mpButton
            variant="quiet"
            type="button"
            [disabled]="service.notifications().length === 0"
            (click)="service.clear()"
          >
            {{ text('meridian.notifications.clearAll') }}
          </button>
        </div>
        <ul>
          @for (item of service.notifications(); track item.id) {
            <li [class]="item.category">
              <mp-icon class="kind" [name]="icon(item)" />
              <div class="content">
                <div class="row">
                  <strong>{{ format(item.title) }}</strong>
                  <time [attr.datetime]="iso(item)">{{ time(item) }}</time>
                </div>
                @if (item.detail; as detail) {
                  <div>{{ format(detail) }}</div>
                }
                @if (item.details; as details) {
                  <details>
                    <summary>{{ text('meridian.notifications.details') }}</summary>
                    <pre>{{ details }}</pre>
                  </details>
                }
                @if (item.actions.length) {
                  <div class="actions">
                    @for (action of item.actions; track $index) {
                      <button mpButton type="button" (click)="run(item, action)">
                        {{ format(action.label) }}
                      </button>
                    }
                  </div>
                }
              </div>
              <button
                mpIconButton
                type="button"
                icon="close"
                [size]="14"
                [label]="removeLabel(item)"
                (click)="item.remove()"
              ></button>
            </li>
          } @empty {
            <li class="empty">{{ text('meridian.notifications.none') }}</li>
          }
        </ul>
      </div>
    </ng-template>
    <div class="balloons" aria-live="polite">
      @for (item of service.balloons(); track item.id) {
        <div
          class="balloon"
          [class]="item.category"
          [attr.role]="item.category === 'error' ? 'alert' : 'status'"
          (mouseenter)="item.hold()"
          (mouseleave)="item.release()"
          (focusin)="item.hold()"
          (focusout)="item.release()"
        >
          <mp-icon class="kind" [name]="icon(item)" />
          <div class="content">
            <strong>{{ format(item.title) }}</strong>
            @if (item.detail; as detail) {
              <div>{{ format(detail) }}</div>
            }
            @if (item.actions.length) {
              <div class="actions">
                @for (action of item.actions; track $index) {
                  <button mpButton type="button" (click)="run(item, action)">
                    {{ format(action.label) }}
                  </button>
                }
              </div>
            }
          </div>
          <button
            mpIconButton
            type="button"
            icon="close"
            [size]="14"
            [label]="text('meridian.notifications.dismiss')"
            (click)="item.hideBalloon()"
          ></button>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .bell {
      position: relative;
      display: inline-flex;
      align-items: center;
      padding: 0 var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: transparent;
      border: 0;
      border-radius: var(--mp-radius);
    }
    .bell:hover {
      background: var(--mp-color-hover);
    }
    .badge::before {
      content: attr(data-count);
    }
    .badge {
      margin-inline-start: var(--mp-space-1);
      padding: 0 4px;
      font-size: 10px;
      line-height: 14px;
      color: var(--mp-color-accent-text);
      background: var(--mp-color-accent);
      border-radius: 7px;
    }
    .centre,
    .balloon {
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .centre {
      inline-size: min(380px, 90vw);
      max-block-size: 60vh;
      overflow: auto;
    }
    .header {
      position: sticky;
      inset-block-start: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--mp-space-2) var(--mp-space-3);
      background: var(--mp-color-chrome);
      border-block-end: 1px solid var(--mp-color-border);
    }
    h2 {
      margin: 0;
      font-size: inherit;
      font-weight: 600;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li,
    .balloon {
      display: flex;
      align-items: flex-start;
      gap: var(--mp-space-3);
      padding: var(--mp-space-3);
    }
    li + li {
      border-block-start: 1px solid var(--mp-color-border);
    }
    .content {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: var(--mp-space-1);
      min-inline-size: 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: var(--mp-space-3);
    }
    time,
    .empty {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
    pre {
      max-block-size: 200px;
      overflow: auto;
      margin: var(--mp-space-2) 0 0;
      font-family: var(--mp-font-family-mono);
      font-size: var(--mp-font-size-small);
      white-space: pre-wrap;
    }
    .actions {
      display: flex;
      gap: var(--mp-space-2);
      margin-block-start: var(--mp-space-2);
    }
    .kind {
      flex: none;
      margin-block-start: 1px;
    }
    .info .kind {
      color: var(--mp-color-accent);
    }
    .success .kind {
      color: light-dark(#1d6b22, #7fcf86);
    }
    .warning .kind {
      color: var(--mp-color-warning);
    }
    .error .kind {
      color: var(--mp-color-danger);
    }
    .balloons {
      position: fixed;
      inset-block-end: 32px;
      inset-inline-end: 12px;
      z-index: 900;
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-3);
      inline-size: min(360px, calc(100vw - 24px));
      pointer-events: none;
    }
    .balloon {
      pointer-events: auto;
    }
  `,
})
export class NotificationBell {
  protected readonly service = inject(NotificationService);
  private readonly i18n = inject(I18nService);
  private readonly logger = inject(LogService).forSource('meridian.notifications');
  protected readonly positions = POSITIONS;

  protected readonly label = computed(() =>
    this.i18n.format(msg('meridian.notifications.bell', { unread: this.service.unread() })),
  );

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected format(ref: MessageRef): string {
    return this.i18n.format(ref);
  }

  protected icon(notification: Notification): string {
    return ICONS[notification.category];
  }

  protected time(notification: Notification): string {
    return new Date(notification.time).toLocaleTimeString(this.i18n.locale(), {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  protected iso(notification: Notification): string {
    return new Date(notification.time).toISOString();
  }

  protected removeLabel(notification: Notification): string {
    return this.i18n.format(
      msg('meridian.notifications.remove', { title: this.format(notification.title) }),
    );
  }

  /** Runs a notification's action and hides its balloon. */
  protected async run(notification: Notification, action: NotificationAction): Promise<void> {
    notification.hideBalloon();
    try {
      await action.perform();
    } catch (error) {
      this.logger.error('A notification action failed.', error);
    }
  }

  protected close(): void {
    this.service.setCentreOpen(false);
  }

  /** Closes on a click outside, except on the button, which toggles by itself. */
  protected onOutsideClick(event: MouseEvent, origin: CdkOverlayOrigin): void {
    const button = origin.elementRef.nativeElement as HTMLElement;
    if (event.target instanceof Node && button.contains(event.target)) return;
    this.close();
  }

  protected onKeydown(event: KeyboardEvent, origin: CdkOverlayOrigin): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    this.close();
    (origin.elementRef.nativeElement as HTMLElement).focus();
  }
}
