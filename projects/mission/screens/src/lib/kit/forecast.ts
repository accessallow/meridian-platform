import { ChargeForecast } from '@mc/model';
import { ChartData, Point, timeTicks } from './line-chart';
import { MissionData } from './mission-data';

const PAST = 60;

/** The battery charge of the last hour, and what it will be in the next revolutions. */
export function forecastChart(
  data: MissionData,
  forecast: readonly ChargeForecast[],
  limits: ChartData['limits'] = [],
  compare = false,
): ChartData {
  const now = data.time();
  const span: Point = [now - PAST * 60_000, forecast.at(-1)?.time ?? now];
  const ahead = forecast.filter((f) => f.time >= now);
  const bands: { from: number; to: number; tone: 'muted'; text: string }[] = [];
  forecast.forEach((f, i) => {
    const before = forecast[i - 1];
    if (f.sunlit) return;
    const band = bands.at(-1);
    if (band && before && !before.sunlit) band.to = f.time;
    else bands.push({ from: f.time, to: f.time, tone: 'muted', text: 'Shadow' });
  });
  return {
    x: span,
    y: [20, 100],
    xTicks: timeTicks(span, 30 * 60_000),
    yTicks: [20, 40, 60, 80, 100],
    now,
    bands,
    limits,
    series: [
      { name: 'Measured', tone: 'good', points: data.history('power.charge', PAST) },
      {
        name: 'Expected',
        tone: 'good',
        dashed: true,
        points: ahead.map((f) => [f.time, f.charge]),
      },
      ...(compare
        ? [
            {
              name: 'Without this procedure',
              tone: 'bad' as const,
              dashed: true,
              points: ahead.map((f): Point => [f.time, f.without]),
            },
          ]
        : []),
    ],
  };
}
