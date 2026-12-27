import { Component, computed, input } from '@angular/core';
import { Tone, TONES } from './tones';

export type Point = readonly [x: number, y: number];

export interface Series {
  readonly name: string;
  readonly tone: Tone;
  /** `NaN` leaves a gap. */
  readonly points: readonly Point[];
  /** For what is only expected. */
  readonly dashed?: boolean;
  /** Colours the area below the line. */
  readonly filled?: boolean;
}

/** What a chart shows. `x` is in any unit, for example mission time. */
export interface ChartData {
  readonly x: Point;
  readonly y: Point;
  readonly xTicks: readonly { readonly at: number; readonly text: string }[];
  readonly yTicks: readonly number[];
  readonly series: readonly Series[];
  /** Periods, for example the shadow. */
  readonly bands?: readonly {
    readonly from: number;
    readonly to: number;
    readonly tone: Tone;
    readonly text?: string;
  }[];
  readonly limits?: readonly { readonly at: number; readonly text: string; readonly tone: Tone }[];
  readonly now?: number;
}

const SIZE = 1000;

/** The line through `points` in a field of 1000 by 1000, cut off at the edges of the chart. */
export function linePath(points: readonly Point[], x: Point, y: Point): string {
  let path = '';
  let drawing = false;
  for (const [px, py] of points) {
    if (Number.isNaN(py) || px < x[0] || px > x[1]) {
      drawing = false;
      continue;
    }
    path += `${drawing ? 'L' : 'M'}${place(px, x).toFixed(1)} ${(SIZE - place(py, y)).toFixed(1)}`;
    drawing = true;
  }
  return path;
}

function place(value: number, [low, high]: Point): number {
  return Math.max(0, Math.min(1, (value - low) / (high - low))) * SIZE;
}

/**
 * Lines over time. The drawing stretches to any size, and its text does not: that is beside it, in
 * HTML. With two lines or more there is a legend.
 */
@Component({
  selector: 'mc-line-chart',
  template: `
    @if (chart().series.length > 1) {
      <ul class="legend" aria-hidden="true">
        @for (series of chart().series; track series.name) {
          <li [class]="series.tone">
            <span [class.dashed]="series.dashed"></span>{{ series.name }}
          </li>
        }
      </ul>
    }
    <div class="plot" role="img" [attr.aria-label]="label()">
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        @for (band of bands(); track $index) {
          <rect
            [class]="band.tone"
            [attr.x]="band.x"
            y="0"
            [attr.width]="band.width"
            height="1000"
          />
        }
        @for (tick of yTicks(); track tick.text) {
          <path class="grid" [attr.d]="'M0 ' + tick.y + 'H1000'" />
        }
        @for (line of lines(); track line.name) {
          @if (line.area) {
            <path class="area" [class]="line.tone" [attr.d]="line.area" />
          }
          <path
            class="line"
            [class]="line.tone"
            [class.dashed]="line.dashed"
            [attr.d]="line.path"
          />
        }
        @for (limit of limits(); track limit.text) {
          <path class="limit" [class]="limit.tone" [attr.d]="'M0 ' + limit.y + 'H1000'" />
        }
        @if (now() !== null) {
          <path class="now" [attr.d]="'M' + now() + ' 0V1000'" />
        }
      </svg>
      @for (tick of yTicks(); track tick.text) {
        <span class="y" [style.inset-block-start.%]="tick.y / 10">{{ tick.text }}</span>
      }
      @for (tick of xTicks(); track $index) {
        <span class="x" [style.inset-inline-start.%]="tick.x">{{ tick.text }}</span>
      }
      @for (band of bands(); track $index) {
        <span class="period" [style.inset-inline-start.%]="(band.x + band.width / 2) / 10">{{
          band.text
        }}</span>
      }
      @for (limit of limits(); track limit.text) {
        <span class="limit-name" [class]="limit.tone" [style.inset-block-start.%]="limit.y / 10">{{
          limit.text
        }}</span>
      }
    </div>
  `,
  styles: `
    ${TONES}
    :host {
      display: flex;
      flex-direction: column;
      min-block-size: 130px;
      block-size: 100%;
      font-size: var(--mp-font-size-small);
      font-variant-numeric: tabular-nums;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 2px var(--mp-space-4);
      margin: 0 0 4px;
      padding: 0;
      list-style: none;
    }
    .legend span {
      display: inline-block;
      inline-size: 16px;
      margin-inline-end: 5px;
      vertical-align: middle;
      border-block-start: 2px solid var(--tone);
    }
    .legend .dashed {
      border-block-start-style: dashed;
    }
    .plot {
      position: relative;
      flex: 1;
      min-block-size: 70px;
      margin: 6px 14px 18px 34px;
      border-inline-start: 1px solid var(--mp-color-control-border);
      border-block-end: 1px solid var(--mp-color-control-border);
    }
    svg {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
    }
    path {
      fill: none;
      stroke: var(--tone);
      stroke-width: 1.8;
      vector-effect: non-scaling-stroke;
    }
    .grid {
      stroke: var(--mp-color-border);
      stroke-width: 1;
    }
    .dashed {
      stroke-dasharray: 3 4;
    }
    .limit {
      stroke-width: 1.2;
      stroke-dasharray: 6 4;
    }
    .now {
      stroke: var(--mp-color-text);
      stroke-width: 1;
    }
    .area {
      fill: var(--tone);
      fill-opacity: 0.16;
      stroke: none;
    }
    rect {
      fill: var(--tone);
      fill-opacity: 0.13;
    }
    .plot > span {
      position: absolute;
      color: var(--mp-color-text-muted);
      line-height: 1;
      white-space: nowrap;
    }
    .plot > .y {
      inset-inline-end: calc(100% + 5px);
      transform: translateY(-50%);
    }
    .plot > .x {
      inset-block-start: calc(100% + 5px);
      transform: translateX(-50%);
    }
    .plot > .period {
      inset-block-start: 2px;
      transform: translateX(-50%);
    }
    .plot > .limit-name {
      inset-inline-end: 2px;
      padding: 1px 2px;
      color: var(--tone);
      background: color-mix(in srgb, var(--mp-color-surface) 80%, transparent);
      transform: translateY(-110%);
    }
  `,
})
export class LineChart {
  readonly chart = input.required<ChartData>();
  /** What it shows, for those who do not see it. */
  readonly label = input.required<string>();

  protected readonly lines = computed(() => {
    const { series, x, y } = this.chart();
    return series.map(({ name, tone, points, dashed = false, filled = false }) => {
      const path = linePath(points, x, y);
      const known = filled ? points.filter(([px]) => px >= x[0] && px <= x[1]) : [];
      const [first, last] = [known[0], known.at(-1)];
      const area =
        first && last && path
          ? `${path}L${place(last[0], x).toFixed(1)} 1000L${place(first[0], x).toFixed(1)} 1000Z`
          : null;
      return { name, tone, dashed, path, area };
    });
  });
  protected readonly yTicks = computed(() => {
    const { y, yTicks } = this.chart();
    return yTicks.map((at) => ({ text: at.toLocaleString('en'), y: SIZE - place(at, y) }));
  });
  protected readonly xTicks = computed(() => {
    const { x, xTicks } = this.chart();
    return xTicks
      .filter(({ at }) => at >= x[0] && at <= x[1])
      .map(({ at, text }) => ({ text, x: place(at, x) / 10 }));
  });
  protected readonly bands = computed(() => {
    const { x, bands = [] } = this.chart();
    return bands.map(({ from, to, tone, text = '' }) => {
      const start = place(from, x);
      return { tone, text, x: start, width: place(to, x) - start };
    });
  });
  protected readonly limits = computed(() => {
    const { y, limits = [] } = this.chart();
    return limits.map(({ at, text, tone }) => ({ text, tone, y: SIZE - place(at, y) }));
  });
  protected readonly now = computed(() => {
    const { x, now } = this.chart();
    return now === undefined || now < x[0] || now > x[1] ? null : place(now, x);
  });
}

/** Ticks at full `step`s of mission time, as `HH:MM`. */
export function timeTicks([from, to]: Point, step: number): ChartData['xTicks'] {
  const ticks = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
    ticks.push({ at, text: new Date(at).toISOString().slice(11, 16) });
  }
  return ticks;
}
