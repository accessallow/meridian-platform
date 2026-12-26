import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ViewContext } from '@meridian/windows';
import { Fleet, TelemetrySource } from '@mc/model';
import { SPANS } from './charts-view';
import { TelemetryChart } from './telemetry-chart';

/** One large chart, which stays on its satellite whatever is in focus. */
@Component({
  selector: 'mc-chart-view',
  imports: [TelemetryChart],
  template: `
    @if (channel(); as channel) {
      <div class="bar">
        <strong>{{ channel.satellite.name }}</strong>
        <label>
          Time
          <select (change)="choose($event)">
            @for (span of spans; track span) {
              <option [value]="span" [selected]="span === minutes()">{{ span }} minutes</option>
            }
          </select>
        </label>
      </div>
      <mc-telemetry-chart
        [satellite]="channel.satellite"
        [point]="channel.point"
        [minutes]="minutes()"
      />
    } @else {
      <p>This satellite or telemetry point is no longer available.</p>
    }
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
    mc-telemetry-chart {
      flex: 1;
    }
    p {
      padding: var(--mp-space-3);
    }
  `,
})
export class ChartView {
  private readonly view = inject(ViewContext);
  private readonly fleet = lookupSignal(Fleet);
  private readonly telemetry = lookupSignal(TelemetrySource);
  protected readonly spans = SPANS;
  readonly minutes = signal(100);

  protected readonly channel = computed(() => {
    const [satelliteId, pointId] = (this.view.key ?? '').split('/');
    const satellite = this.fleet()
      ?.satellites()
      .find((s) => s.id === satelliteId);
    const point = this.telemetry()?.points.find((p) => p.id === pointId);
    return satellite && point ? { satellite, point } : null;
  });

  constructor() {
    effect(() => {
      const channel = this.channel();
      if (!channel) return;
      untracked(() => {
        this.view.displayName.set(`${channel.satellite.name} · ${channel.point.name}`);
      });
    });
  }

  protected choose(event: Event): void {
    this.minutes.set(Number((event.target as HTMLSelectElement).value));
  }

  serializeState(): unknown {
    return { minutes: untracked(this.minutes) };
  }

  restoreState(state: unknown): void {
    const minutes = (state as { minutes?: unknown } | null)?.minutes;
    if (SPANS.some((s) => s === minutes)) this.minutes.set(minutes as number);
  }
}
