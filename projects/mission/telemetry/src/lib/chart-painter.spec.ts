import { TelemetryPoint, TelemetrySamples } from '@mc/model';
import {
  ChartContext,
  ChartStyle,
  paintChart,
  plotOf,
  sampleAt,
  timeTicks,
  valueRange,
  valueTicks,
  xOf,
  yOf,
} from './chart-painter';

const MINUTE = 60_000;
const START = Date.parse('2027-01-15T06:00:00Z');
const charge: TelemetryPoint = {
  id: 'charge',
  name: 'Battery charge',
  subsystem: 'Power',
  unit: '%',
  decimals: 1,
  limits: { alarmLow: 55, warningLow: 65 },
};
const heater: TelemetryPoint = { ...charge, id: 'heater', limits: {}, states: ['Off', 'On'] };

const samples = (...values: number[]): TelemetrySamples => ({
  times: Float64Array.from(values, (_, i) => START + i * MINUTE),
  values: Float32Array.from(values),
});

const style: ChartStyle = {
  line: 'blue',
  text: 'grey',
  grid: 'silver',
  surface: 'white',
  warning: 'orange',
  alarm: 'red',
  font: '11px x',
};

/** A canvas context that records what is drawn, with the colour in effect. */
function recorder() {
  const calls: { name: string; args: unknown[]; fill: string; stroke: string }[] = [];
  const state: Record<string, unknown> = {};
  const context = new Proxy(state, {
    get: (target, name: string) =>
      name in target
        ? target[name]
        : (...args: unknown[]) => {
            calls.push({
              name,
              args,
              fill: String(target['fillStyle']),
              stroke: String(target['strokeStyle']),
            });
          },
  }) as unknown as ChartContext;
  const of = (name: string) => calls.filter((c) => c.name === name);
  return { context, of };
}

describe('ticks', () => {
  it('are round values', () => {
    expect(valueTicks(0, 100, 4)).toEqual([0, 50, 100]);
    expect(valueTicks(46, 104, 5)).toEqual([60, 80, 100]);
    expect(valueTicks(-0.01, 0.05, 3).map((t) => +t.toFixed(3))).toEqual([0, 0.02, 0.04]);
  });

  it('are whole minutes', () => {
    const ticks = timeTicks(START - 90_000, START + 29 * MINUTE, 3);
    expect(ticks.map((t) => (t - START) / MINUTE)).toEqual([0, 15]);
    expect(timeTicks(START, START + 600 * MINUTE, 2)).toHaveLength(11);
  });
});

describe('valueRange', () => {
  it('fits the samples, and widens to a limit that is near', () => {
    const [low, high] = valueRange(charge, samples(100, 90).values);
    expect(low).toBeGreaterThan(85);
    expect(high).toBeLessThan(102);
    expect(valueRange(charge, samples(100, 70).values)[0]).toBeLessThan(55);
  });

  it('does not blow noise up, and copes with nothing', () => {
    const [low, high] = valueRange(charge, samples(100, 100.02).values);
    expect(high - low).toBeGreaterThan(2);
    expect(valueRange(charge, samples(NaN).values)).toEqual([0, 1]);
    expect(valueRange(heater, samples(0).values)).toEqual([-0.2, 1.2]);
  });
});

describe('plot', () => {
  const data = samples(100, 80, 60, 50);
  const plot = plotOf(charge, data, { width: 300, height: 120 }, START, START + 3 * MINUTE);

  it('runs from left to right and from bottom to top', () => {
    expect(xOf(plot, START)).toBe(plot.left);
    expect(xOf(plot, START + 3 * MINUTE)).toBe(plot.right);
    expect(yOf(plot, 100)).toBeLessThan(yOf(plot, 50));
  });

  it('finds the sample under the pointer', () => {
    expect(sampleAt(plot, data.times, plot.left - 20)).toBe(0);
    expect(sampleAt(plot, data.times, xOf(plot, START + 1.4 * MINUTE))).toBe(1);
    expect(sampleAt(plot, data.times, xOf(plot, START + 1.6 * MINUTE))).toBe(2);
    expect(sampleAt(plot, data.times, 1000)).toBe(3);
    expect(sampleAt(plot, new Float64Array(), 10)).toBe(-1);
  });
});

describe('paintChart', () => {
  const paint = (point: TelemetryPoint, data: TelemetrySamples, marked?: number) => {
    const canvas = recorder();
    const plot = plotOf(point, data, { width: 300, height: 120 }, START, START + 3 * MINUTE);
    paintChart(canvas.context, plot, point, data, style, marked);
    return canvas;
  };

  it('marks the zones beyond the limits and the newest value in their colours', () => {
    const { of } = paint(charge, samples(100, 80, 60, 50));
    expect(of('fillRect').map((c) => c.fill)).toEqual(['orange', 'red']);
    expect(of('arc')).toHaveLength(1);
    expect(of('fill')[0]?.fill).toBe('red');
    expect(paint(charge, samples(100, 99)).of('fillRect')).toEqual([]);
  });

  it('leaves a gap where nothing was measured', () => {
    const line = (...values: number[]) => {
      const calls = paint({ ...charge, limits: {} }, samples(...values));
      return calls.of('lineTo').filter((c) => c.stroke === 'blue').length;
    };
    expect(line(90, 80, 70, 60)).toBe(3);
    expect(line(90, NaN, 70, 60)).toBe(1);
  });

  it('draws a switch as steps between named states', () => {
    const { of } = paint(heater, samples(0, 1, 1));
    expect(of('fillText').map((c) => c.args[0])).toEqual(expect.arrayContaining(['Off', 'On']));
    expect(of('lineTo').filter((c) => c.stroke === 'blue')).toHaveLength(4);
  });

  it('draws a crosshair on the marked sample', () => {
    const { of } = paint(charge, samples(100, 80, 60, 50), 1);
    expect(of('arc')).toHaveLength(2);
    expect(of('fill').map((c) => c.fill)).toEqual(['red', 'blue']);
  });

  it('puts round numbers of the shown unit where their values are', () => {
    const { context, of } = recorder();
    const point: TelemetryPoint = {
      ...charge,
      limits: {},
      display: { unit: '°F', factor: 1.8, offset: 32 },
    };
    const data = samples(10, 20, 30);
    const plot = plotOf(point, data, { width: 400, height: 200 }, START, START + 2 * MINUTE);
    paintChart(context, plot, point, data, style);
    const label = of('fillText').find((c) => c.args[0] === '60');
    // Lines are drawn on whole pixels.
    expect(Math.abs(Number(label?.args[2]) - yOf(plot, (60 - 32) / 1.8))).toBeLessThan(1);
  });
});
