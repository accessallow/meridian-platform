import { Component, computed, inject } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { Icon } from '@meridian/ui';
import { AlarmLog } from '@mc/model';
import { AlarmRequests } from './alarm-requests';

const plural = (count: number, noun: string) => `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

/** The status bar's count of open alarms. It opens the Alarms view. */
@Component({
  selector: 'mc-alarm-badge',
  imports: [Icon],
  template: `
    <button type="button" title="Show the alarms" (click)="requests.show()">
      <mp-icon [name]="icon()" [size]="14" />
      <span role="status">{{ text() }}</span>
    </button>
  `,
  styles: `
    button {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
      min-block-size: 24px;
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: none;
      border: 0;
      cursor: pointer;
    }
    button:hover {
      background: var(--mp-color-hover);
    }
    button:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }
  `,
})
export class AlarmBadge {
  protected readonly requests = inject(AlarmRequests);
  private readonly log = lookupSignal(AlarmLog);
  private readonly counts = computed(() => {
    const open = this.log()?.open() ?? [];
    const alarms = open.filter((a) => a.severity() === 'alarm').length;
    return { alarms, warnings: open.length - alarms };
  });
  protected readonly icon = computed(() => {
    const { alarms, warnings } = this.counts();
    return alarms ? 'mc-alarm' : warnings ? 'mc-warning' : 'mc-cleared';
  });
  protected readonly text = computed(() => {
    const { alarms, warnings } = this.counts();
    if (!alarms && !warnings) return 'No open alarms';
    return [alarms && plural(alarms, 'alarm'), warnings && plural(warnings, 'warning')]
      .filter(Boolean)
      .join(', ');
  });
}
