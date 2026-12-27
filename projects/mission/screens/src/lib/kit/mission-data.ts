import { computed, Signal } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import {
  CommandLink,
  conditionOf,
  formatMissionTime,
  formatValue,
  GroundStation,
  MissionClock,
  Pass,
  PassPlan,
  Satellite,
  SatelliteSystems,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import { Point } from './line-chart';
import { Reading } from './readings';
import { Tone } from './tones';

const MOST_POINTS = 240;
const TONE_OF = { nominal: 'plain', warning: 'warn', alarm: 'bad' } as const;

/** What the screens read about one satellite. All of it is reactive. */
export interface MissionData {
  /** Mission time in whole seconds. */
  readonly time: Signal<number>;
  readonly systems: Signal<SatelliteSystems | null>;
  readonly station: Signal<GroundStation | null>;
  /** The contact under way or the next one. */
  readonly pass: Signal<Pass | null>;
  value(pointId: string): number;
  text(pointId: string): string;
  tone(pointId: string): Tone;
  reading(pointId: string, name?: string): Reading;
  /** The samples of the last `minutes`, thinned out. */
  history(pointId: string, minutes: number): readonly Point[];
}

/** Call it in an injection context. */
export function missionData(satellite: Signal<Satellite>): MissionData {
  const clock = lookupSignal(MissionClock);
  const telemetry = lookupSignal(TelemetrySource);
  const link = lookupSignal(CommandLink);
  const plan = lookupSignal(PassPlan);
  const systems = lookupSignal(SatelliteSystems);
  const time = computed(() => Math.floor((clock()?.time() ?? 0) / 1000) * 1000);
  const point = (id: string): TelemetryPoint | undefined =>
    telemetry()?.points.find((p) => p.id === id);
  const value = (id: string) => telemetry()?.value(satellite().id, id) ?? NaN;
  const text = (id: string) => {
    const known = point(id);
    return known ? formatValue(known, value(id)) : 'No data';
  };
  const tone = (id: string): Tone => {
    const known = point(id);
    return known ? TONE_OF[conditionOf(known, value(id))] : 'plain';
  };
  return {
    time,
    systems: computed(() => systems() ?? null),
    station: computed(() => link()?.contact(satellite().id) ?? null),
    pass: computed(() => {
      const { id } = satellite();
      return (
        plan()
          ?.upcoming()
          .find((p) => p.satellite.id === id && p.end > time()) ?? null
      );
    }),
    value,
    text,
    tone,
    reading: (id, name) => {
      const known = point(id);
      const limits = known?.limits;
      const low = limits?.alarmLow ?? limits?.warningLow;
      const high = limits?.alarmHigh ?? limits?.warningHigh;
      const now = value(id);
      // With one limit alone, twice its distance from zero is the other end of the scale.
      const from = low ?? (high === undefined ? NaN : 0);
      const to = high ?? (low === undefined ? NaN : low > 0 ? Math.max(100, low * 1.5) : 0);
      const at = (now - from) / (to - from);
      return {
        name: name ?? known?.name ?? id,
        value: text(id),
        tone: tone(id),
        ...(Number.isNaN(at) ? {} : { at }),
      };
    },
    history: (id, minutes) => {
      const source = telemetry();
      if (!source) return [];
      const until = source.updated();
      const { times, values } = source.samples(satellite().id, id, until - minutes * 60_000, until);
      const every = Math.max(1, Math.ceil(times.length / MOST_POINTS));
      const points: Point[] = [];
      for (let i = times.length - 1; i >= 0; i -= every) {
        points.push([times[i] ?? 0, values[i] ?? NaN]);
      }
      return points.reverse();
    },
  };
}

/** `HH:MM:SS` in UTC. */
export function clockTime(time: number): string {
  return formatMissionTime(time).slice(11);
}

/** A period as `04:05`, or `1:04:05` from an hour on. */
export function countdown(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h > 0 ? `${String(h)}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** A repeatable value from 0 to 1, for the look of noise. */
export function scatter(seed: number, index: number): number {
  const x = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A number with so many decimals, and no minus before a nothing. */
export function fixed(value: number, decimals: number): string {
  const text = value.toFixed(decimals);
  return Number(text) === 0 ? text.replace('-', '') : text;
}
