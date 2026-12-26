import { Component, computed, inject, input, signal } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { CanvasPainter, Icon, Painter } from '@meridian/ui';
import { ViewContext } from '@meridian/windows';
import {
  conditionName,
  conditionOf,
  formatMissionTime,
  formatValue,
  Satellite,
  TelemetryPoint,
  TelemetrySamples,
  TelemetrySource,
} from '@mc/model';
import { chartStyleOf, paintChart, plotOf, sampleAt, xOf } from './chart-painter';

const NOTHING: TelemetrySamples = { times: new Float64Array(), values: new Float32Array() };

/**
 * A live chart of one telemetry point: its last minutes, its limits, and the value under the
 * pointer. The Telemetry view has the same values as text.
 */
@Component({
  selector: 'mc-telemetry-chart',
  imports: [CanvasPainter, Icon],
  template: `
    <div class="head">
      <span class="name">{{ point().name }}</span>
      @if (condition() !== 'nominal') {
        <span [class]="'state ' + condition()">
          <mp-icon [name]="condition() === 'alarm' ? 'error' : 'warning'" [size]="14" />
          {{ conditionText() }}
        </span>
      }
      <span class="value">{{ value() }}</span>
    </div>
    <div class="plot">
      <canvas
        [mpPainter]="painter()"
        role="img"
        [attr.aria-label]="summary()"
        (pointermove)="pointer.set($event.offsetX)"
        (pointerleave)="pointer.set(null)"
      ></canvas>
      @if (tip(); as tip) {
        <div class="tip" aria-hidden="true" [style.left.px]="tip.x" [class.flip]="tip.flip">
          <strong>{{ tip.value }}</strong> {{ tip.time }}
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-block-size: 0;
    }
    .head {
      display: flex;
      align-items: center;
      gap: var(--mp-space-3);
      padding: var(--mp-space-1) var(--mp-space-2);
    }
    .name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--mp-color-text-muted);
    }
    .value {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .state {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-1);
    }
    .warning {
      color: var(--mp-color-warning);
    }
    .alarm {
      color: var(--mp-color-danger);
    }
    .plot {
      position: relative;
      flex: 1;
      min-block-size: 0;
    }
    canvas {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
    }
    .tip {
      position: absolute;
      inset-block-start: 4px;
      margin-inline-start: 8px;
      padding: 2px 6px;
      font-size: var(--mp-font-size-small);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      pointer-events: none;
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .tip.flip {
      transform: translateX(calc(-100% - 16px));
    }
  `,
})
export class TelemetryChart {
  readonly satellite = input.required<Satellite>();
  readonly point = input.required<TelemetryPoint>();
  /** How many minutes it shows. */
  readonly minutes = input.required<number>();

  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly showing = inject(ViewContext).showing;
  private readonly size = signal(
    { width: 0, height: 0 },
    { equal: (a, b) => a.width === b.width && a.height === b.height },
  );
  /** The pointer's distance from the left edge, or `null` when it is elsewhere. */
  protected readonly pointer = signal<number | null>(null);

  private readonly span = computed(() => {
    const to = this.telemetry()?.updated() ?? 0;
    return { from: to - this.minutes() * 60_000, to };
  });
  private readonly samples = computed(() => {
    const { from, to } = this.span();
    if (!this.showing()) return NOTHING;
    return this.telemetry()?.samples(this.satellite().id, this.point().id, from, to) ?? NOTHING;
  });
  private readonly latest = computed(
    () => this.telemetry()?.value(this.satellite().id, this.point().id) ?? NaN,
  );
  protected readonly value = computed(() => formatValue(this.point(), this.latest()));
  protected readonly condition = computed(() => conditionOf(this.point(), this.latest()));
  protected readonly conditionText = computed(() => conditionName(this.condition()));

  private readonly plot = computed(() => {
    const { from, to } = this.span();
    return plotOf(this.point(), this.samples(), this.size(), from, to);
  });
  private readonly marked = computed(() => {
    const x = this.pointer();
    return x === null ? -1 : sampleAt(this.plot(), this.samples().times, x);
  });
  protected readonly tip = computed(() => {
    const i = this.marked();
    const { times, values } = this.samples();
    const time = times[i];
    if (time === undefined) return null;
    const plot = this.plot();
    const x = xOf(plot, time);
    return {
      x,
      flip: x > (plot.left + plot.right) / 2,
      value: formatValue(this.point(), values[i] ?? NaN),
      time: formatMissionTime(time).slice(11),
    };
  });

  protected readonly summary = computed(() => {
    const [point, values] = [this.point(), this.samples().values.filter((v) => !Number.isNaN(v))];
    const intro = `${point.name}, last ${String(this.minutes())} minutes`;
    if (values.length === 0) return `${intro}: no data`;
    if (point.states) return `${intro}: now ${this.value()}`;
    const low = values.reduce((a, b) => Math.min(a, b));
    const high = values.reduce((a, b) => Math.max(a, b));
    return `${intro}: now ${this.value()}, between ${formatValue(point, low)} and ${formatValue(point, high)}`;
  });

  protected readonly painter = computed<Painter>(() => {
    const [point, samples, marked] = [this.point(), this.samples(), this.marked()];
    const { from, to } = this.span();
    return (context, width, height, canvas) => {
      this.size.set({ width, height });
      const plot = plotOf(point, samples, { width, height }, from, to);
      paintChart(context, plot, point, samples, chartStyleOf(canvas), marked);
    };
  });
}
