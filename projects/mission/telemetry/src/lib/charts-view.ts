import { Component, computed, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { TelemetrySource } from '@mc/model';
import { injectFocus } from './focus-context';
import { TelemetryChart } from './telemetry-chart';

/** How much time the charts can show, in minutes. An orbit takes a little over 90. */
export const SPANS = [10, 30, 100] as const;
const KEY_POINTS = 'key';

/** The Charts view: the telemetry of the satellite in focus, one small chart for each point. */
@Component({
  selector: 'mc-charts-view',
  imports: [TelemetryChart],
  template: `
    <div class="bar">
      <strong>{{ satellite()?.name ?? 'No satellite' }}</strong>
      <label>
        Show
        <select (change)="choose($event)">
          @for (group of groups(); track group.id) {
            <option [value]="group.id" [selected]="group.id === shown()">{{ group.name }}</option>
          }
        </select>
      </label>
      <label>
        Time
        <select (change)="minutes.set(number($event))">
          @for (span of spans; track span) {
            <option [value]="span" [selected]="span === minutes()">{{ span }} minutes</option>
          }
        </select>
      </label>
    </div>
    <div class="charts" role="group" aria-label="Charts" tabindex="0">
      @if (satellite(); as satellite) {
        @for (point of points(); track point.id) {
          <mc-telemetry-chart [satellite]="satellite" [point]="point" [minutes]="minutes()" />
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--mp-space-2) var(--mp-space-4);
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
    .charts {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      grid-auto-rows: minmax(110px, 1fr);
      gap: 1px;
      min-block-size: 0;
      overflow: auto;
      background: var(--mp-color-border);
    }
    .charts:focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }
    mc-telemetry-chart {
      background: var(--mp-color-background);
    }
  `,
})
export class ChartsView {
  private readonly telemetry = lookupSignal(TelemetrySource);
  protected readonly satellite = injectFocus();
  protected readonly spans = SPANS;
  readonly minutes = signal(30);
  /** `'key'` for the few most telling points, or the name of a subsystem. */
  readonly shown = signal(KEY_POINTS);

  protected readonly groups = computed(() => {
    const subsystems = new Set((this.telemetry()?.points ?? []).map((p) => p.subsystem));
    return [
      { id: KEY_POINTS, name: 'Key values' },
      ...[...subsystems].map((name) => ({ id: name, name })),
    ];
  });
  protected readonly points = computed(() => {
    const shown = this.shown();
    return (this.telemetry()?.points ?? []).filter((p) =>
      shown === KEY_POINTS ? p.key === true : p.subsystem === shown,
    );
  });

  protected choose(event: Event): void {
    this.shown.set((event.target as HTMLSelectElement).value);
  }

  protected number(event: Event): number {
    return Number((event.target as HTMLSelectElement).value);
  }

  serializeState(): unknown {
    return untracked(() => ({ minutes: this.minutes(), shown: this.shown() }));
  }

  restoreState(state: unknown): void {
    const { minutes, shown } = (state ?? {}) as { minutes?: unknown; shown?: unknown };
    if (SPANS.some((s) => s === minutes)) this.minutes.set(minutes as number);
    if (typeof shown === 'string' && this.groups().some((g) => g.id === shown)) {
      this.shown.set(shown);
    }
  }
}
