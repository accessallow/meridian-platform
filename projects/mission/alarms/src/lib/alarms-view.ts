import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ExplorerManager, OutlineColumn, OutlineView } from '@meridian/explorer';
import { ArrayChildren, Node } from '@meridian/nodes';
import { AlarmLog, TelemetrySource } from '@mc/model';
import { alarmIcon, AlarmNode } from './alarm-node';
import { AlarmRequests } from './alarm-requests';

const COLUMNS: readonly OutlineColumn[] = [
  { id: 'severity', displayName: 'Severity' },
  { id: 'state', displayName: 'State', width: 'minmax(10em, 1.5fr)' },
  { id: 'value', displayName: 'Value' },
  { id: 'now', displayName: 'Now' },
  { id: 'raised', displayName: 'Raised' },
];

/** The Alarms view: what needs attention now, or everything since the shift began. */
@Component({
  selector: 'mc-alarms-view',
  imports: [OutlineView],
  providers: [ExplorerManager],
  template: `
    <div class="bar">
      <label>
        Show
        <select (change)="choose($event)">
          <option value="open" [selected]="!history()">Open alarms</option>
          <option value="all" [selected]="history()">All alarms of the shift</option>
        </select>
      </label>
      <span class="count">{{ count() }}</span>
    </div>
    @if (shown().length === 0) {
      <p>{{ history() ? 'No alarms since the shift began.' : 'No open alarms.' }}</p>
    }
    <mp-outline-view
      label="Alarms"
      treeColumnLabel="Alarm"
      [columns]="columns"
      [rootVisible]="false"
      [hidden]="shown().length === 0"
    />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--mp-space-4);
      padding: var(--mp-space-2) var(--mp-space-3);
      border-block-end: 1px solid var(--mp-color-border);
    }
    label {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    select {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: var(--mp-color-text);
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .count,
    p {
      color: var(--mp-color-text-muted);
    }
    p {
      padding: var(--mp-space-3);
    }
    mp-outline-view {
      flex: 1;
      min-block-size: 0;
    }
    mp-outline-view[hidden] {
      display: none;
    }
  `,
})
export class AlarmsView {
  private readonly manager = inject(ExplorerManager);
  private readonly requests = inject(AlarmRequests);
  private readonly log = lookupSignal(AlarmLog);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly children = new ArrayChildren();
  private readonly nodes = new Map<string, AlarmNode>();
  protected readonly columns = COLUMNS;
  /** Whether to show every alarm, and not only the open ones. */
  readonly history = signal(false);
  protected readonly shown = computed(
    () => (this.history() ? this.log()?.all() : this.log()?.open()) ?? [],
  );
  protected readonly count = computed(() => {
    const open = this.log()?.open().length ?? 0;
    const all = this.log()?.all().length ?? 0;
    return `${String(open)} open, ${String(all)} in all`;
  });

  constructor() {
    this.manager.setRootContext(new Node({ displayName: 'Alarms', children: this.children }));
    this.children.load();
    effect(() => {
      const alarms = this.shown();
      untracked(() => {
        this.children.set(
          alarms.map((alarm) => {
            const node = this.nodes.get(alarm.id) ?? new AlarmNode(alarm, this.telemetry);
            this.nodes.set(alarm.id, node);
            return node;
          }),
        );
      });
    });
    effect(() => {
      for (const alarm of this.shown()) {
        const icon = alarmIcon(alarm);
        untracked(() => this.nodes.get(alarm.id)?.icon.set(icon));
      }
    });
    effect(() => {
      const alarm = this.requests.requested();
      const node = alarm && this.shown().includes(alarm) ? this.nodes.get(alarm.id) : undefined;
      if (node) {
        untracked(() => {
          this.manager.setSelectedNodes([node]);
          this.requests.done();
        });
      }
    });
  }

  protected choose(event: Event): void {
    this.history.set((event.target as HTMLSelectElement).value === 'all');
  }
}
