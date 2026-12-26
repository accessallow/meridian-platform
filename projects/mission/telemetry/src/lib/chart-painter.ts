import {
  conditionOf,
  formatMissionTime,
  fromDisplay,
  TelemetryPoint,
  TelemetrySamples,
  toDisplay,
} from '@mc/model';

/** The part of a 2D canvas context that the chart uses. */
export type ChartContext = Pick<
  CanvasRenderingContext2D,
  | 'arc'
  | 'beginPath'
  | 'clearRect'
  | 'fill'
  | 'fillRect'
  | 'fillStyle'
  | 'fillText'
  | 'font'
  | 'globalAlpha'
  | 'lineJoin'
  | 'lineTo'
  | 'lineWidth'
  | 'moveTo'
  | 'setLineDash'
  | 'stroke'
  | 'strokeStyle'
  | 'textAlign'
  | 'textBaseline'
>;

/** The colours and the font of a chart, from the design tokens. */
export interface ChartStyle {
  readonly line: string;
  readonly text: string;
  readonly grid: string;
  readonly surface: string;
  readonly warning: string;
  readonly alarm: string;
  readonly font: string;
}

/** Where everything is on a chart of a given size. */
export interface Plot {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** Mission time at the left and the right edge. */
  readonly from: number;
  readonly to: number;
  /** The values at the bottom and the top edge. */
  readonly low: number;
  readonly high: number;
}

const MARGIN = { left: 44, right: 10, top: 8, bottom: 20 };
const MINUTE = 60_000;
const TIME_STEPS = [1, 2, 5, 10, 15, 20, 30, 60];

/** Round numbers from `low` to `high`, about `count` of them. */
export function valueTicks(low: number, high: number, count: number): number[] {
  const rough = (high - low) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough;
  const ticks: number[] = [];
  for (let i = Math.ceil(low / step); i * step <= high + step * 1e-6; i++) ticks.push(i * step);
  return ticks;
}

/** Whole minutes from `from` to `to`, about `count` of them. */
export function timeTicks(from: number, to: number, count: number): number[] {
  const rough = (to - from) / MINUTE / Math.max(1, count);
  const step = (TIME_STEPS.find((s) => s >= rough) ?? 60) * MINUTE;
  const ticks: number[] = [];
  for (let time = Math.ceil(from / step) * step; time <= to; time += step) ticks.push(time);
  return ticks;
}

/**
 * The range of values to show: that of the samples with some room, never so narrow that noise
 * looks like news, and wide enough for a limit that is near.
 */
export function valueRange(point: TelemetryPoint, values: Float32Array): [number, number] {
  if (point.states) return [-0.2, point.states.length - 0.8];
  let [low, high] = [Infinity, -Infinity];
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (low > high) return [0, 1];
  const least = 10 ** -point.decimals * 20;
  if (high - low < least) {
    const middle = (low + high) / 2;
    [low, high] = [middle - least / 2, middle + least / 2];
  }
  const span = high - low;
  for (const limit of Object.values<number>({ ...point.limits })) {
    if (limit < low && low - limit <= span) low = limit;
    if (limit > high && limit - high <= span) high = limit;
  }
  const room = (high - low) * 0.08;
  return [low - room, high + room];
}

/** Lays a chart out. */
export function plotOf(
  point: TelemetryPoint,
  samples: TelemetrySamples,
  size: { readonly width: number; readonly height: number },
  from: number,
  to: number,
): Plot {
  const [low, high] = valueRange(point, samples.values);
  return {
    left: MARGIN.left,
    right: Math.max(MARGIN.left + 1, size.width - MARGIN.right),
    top: MARGIN.top,
    bottom: Math.max(MARGIN.top + 1, size.height - MARGIN.bottom),
    from,
    to,
    low,
    high,
  };
}

export const xOf = (plot: Plot, time: number) =>
  plot.left + ((time - plot.from) / (plot.to - plot.from)) * (plot.right - plot.left);
export const yOf = (plot: Plot, value: number) =>
  plot.bottom - ((value - plot.low) / (plot.high - plot.low)) * (plot.bottom - plot.top);

/** The index of the sample nearest to `x` on the plot, or -1 without samples. */
export function sampleAt(plot: Plot, times: Float64Array, x: number): number {
  const time = plot.from + ((x - plot.left) / (plot.right - plot.left)) * (plot.to - plot.from);
  let [low, high] = [0, times.length - 1];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((times[middle] ?? 0) < time) low = middle + 1;
    else high = middle;
  }
  const [before, after] = [times[low - 1], times[low]];
  if (after === undefined) return -1;
  return before !== undefined && time - before < after - time ? low - 1 : low;
}

/**
 * Draws one series: grid and labels, the zones beyond the limits, the line with gaps where there
 * was nothing to measure, a mark on the newest value and, with `marked`, a crosshair on a sample.
 */
export function paintChart(
  context: ChartContext,
  plot: Plot,
  point: TelemetryPoint,
  samples: TelemetrySamples,
  style: ChartStyle,
  marked = -1,
): void {
  const { left, right, top, bottom } = plot;
  context.clearRect(0, 0, right + MARGIN.right, bottom + MARGIN.bottom);
  context.font = style.font;
  paintGrid(context, plot, point, style);
  paintLimits(context, plot, point, style);

  const { times, values } = samples;
  context.strokeStyle = style.line;
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.beginPath();
  let last: number | null = null;
  values.forEach((value, i) => {
    if (Number.isNaN(value)) {
      last = null;
      return;
    }
    const [x, y] = [xOf(plot, times[i] ?? 0), yOf(plot, value)];
    if (last === null) context.moveTo(x, y);
    else {
      // A switch jumps from one state to the next; it is never in between.
      if (point.states) context.lineTo(x, last);
      context.lineTo(x, y);
    }
    last = y;
  });
  context.stroke();

  if (marked >= 0) {
    const x = Math.round(xOf(plot, times[marked] ?? 0)) + 0.5;
    context.strokeStyle = style.text;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, bottom);
    context.stroke();
  }
  for (const i of new Set([values.length - 1, marked])) {
    const value = values[i] ?? NaN;
    if (Number.isNaN(value)) continue;
    const condition = conditionOf(point, value);
    context.fillStyle = condition === 'nominal' ? style.line : style[condition];
    context.strokeStyle = style.surface;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(xOf(plot, times[i] ?? 0), yOf(plot, value), 4.5, 0, 2 * Math.PI);
    context.fill();
    context.stroke();
  }
  // What the line crossed on its way out stays inside the plot.
  context.clearRect(0, 0, left - 6, top);
}

function paintGrid(
  context: ChartContext,
  plot: Plot,
  point: TelemetryPoint,
  style: ChartStyle,
): void {
  const { left, right, top, bottom } = plot;
  const ticks = point.states
    ? point.states.map((_, i) => i)
    : // Round numbers in the unit that is shown, wherever they are on the plot.
      valueTicks(
        toDisplay(point, plot.low),
        toDisplay(point, plot.high),
        Math.max(3, Math.floor((bottom - top) / 34)),
      );
  const step = Math.abs((ticks[1] ?? 1) - (ticks[0] ?? 0));
  const decimals = Math.max(0, -Math.floor(Math.log10(step || 1) + 1e-9));
  context.strokeStyle = style.grid;
  context.fillStyle = style.text;
  context.lineWidth = 1;
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  context.beginPath();
  for (const tick of ticks) {
    const y = Math.round(yOf(plot, point.states ? tick : fromDisplay(point, tick))) + 0.5;
    context.moveTo(left, y);
    context.lineTo(right, y);
    // At the very top there is no room for all of the text.
    if (y < top + 6) continue;
    context.fillText(point.states?.[tick] ?? tick.toFixed(decimals), left - 6, y);
  }
  context.stroke();
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (const time of timeTicks(plot.from, plot.to, Math.floor((right - left) / 70))) {
    const x = xOf(plot, time);
    if (x < left + 12 || x > right - 12) continue;
    context.fillText(formatMissionTime(time).slice(11, 16), x, bottom + 6);
  }
}

function paintLimits(
  context: ChartContext,
  plot: Plot,
  point: TelemetryPoint,
  style: ChartStyle,
): void {
  const { alarmLow, warningLow, warningHigh, alarmHigh } = point.limits ?? {};
  const zone = (limit: number | undefined, end: number, color: string) => {
    if (limit === undefined || point.states) return;
    if (limit <= plot.low || limit >= plot.high) return;
    const y = yOf(plot, limit);
    const edge = Math.max(plot.top, Math.min(plot.bottom, yOf(plot, end)));
    context.fillStyle = color;
    context.globalAlpha = 0.12;
    context.fillRect(plot.left, Math.min(y, edge), plot.right - plot.left, Math.abs(edge - y));
    context.globalAlpha = 1;
    context.strokeStyle = color;
    context.lineWidth = 1;
    context.setLineDash([4, 3]);
    context.beginPath();
    context.moveTo(plot.left, y);
    context.lineTo(plot.right, y);
    context.stroke();
    context.setLineDash([]);
  };
  zone(warningLow, alarmLow ?? plot.low, style.warning);
  zone(alarmLow, plot.low, style.alarm);
  zone(warningHigh, alarmHigh ?? plot.high, style.warning);
  zone(alarmHigh, plot.high, style.alarm);
}

/** Reads the chart's colours and font from the tokens in effect on `element`. */
export function chartStyleOf(element: Element): ChartStyle {
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(`--mp-${name}`).trim();
  return {
    line: token('color-accent'),
    text: token('color-text-muted'),
    grid: token('color-border'),
    surface: token('color-background'),
    warning: token('color-warning'),
    alarm: token('color-danger'),
    font: `11px ${style.fontFamily || 'sans-serif'}`,
  };
}
