import { Signal } from '@angular/core';
import { capability } from '@meridian/core';
import { Satellite } from './model';

/** How good a value is. Limits decide; a value without limits is always nominal. */
export type Condition = 'nominal' | 'warning' | 'alarm';

/** The bounds of the good values: beyond `warning…` needs attention, beyond `alarm…` action. */
export interface Limits {
  readonly alarmLow?: number;
  readonly warningLow?: number;
  readonly warningHigh?: number;
  readonly alarmHigh?: number;
}

/** How to show values in another unit than the one they are measured in. */
export interface DisplayUnit {
  readonly unit: string;
  readonly factor: number;
  readonly offset: number;
}

/** Something a satellite measures and sends. */
export interface TelemetryPoint {
  readonly id: string;
  readonly name: string;
  /** The part of the satellite it belongs to, for example `'Power'`. */
  readonly subsystem: string;
  /** Empty for a point with {@link states}. */
  readonly unit: string;
  /** How many decimals to show. */
  readonly decimals: number;
  /** Reactive: the operator may change them. */
  readonly limits?: Limits;
  /** The unit the operator wants to read, if it is another one. Reactive. */
  readonly display?: DisplayUnit | undefined;
  /** For a switch or a mode: the names of the values 0, 1, and so on. */
  readonly states?: readonly string[];
  /** Among the few points that tell how the satellite is doing. */
  readonly key?: boolean;
}

/** Samples in the order of time. `NaN` where there was nothing to measure. */
export interface TelemetrySamples {
  /** Mission time of each sample, in epoch milliseconds. */
  readonly times: Float64Array;
  readonly values: Float32Array;
}

/**
 * Where telemetry comes from. Views and alarms read only this, so a module over a real feed can
 * take the simulator's place.
 */
export interface TelemetrySource {
  readonly points: readonly TelemetryPoint[];
  /** Mission time of the newest samples. Changes a few times a second at most. */
  readonly updated: Signal<number>;
  /** The newest value, or `NaN`. Reactive. */
  value(satelliteId: string, pointId: string): number;
  /** The kept samples later than `after`, up to and including `until`. Not reactive. */
  samples(satelliteId: string, pointId: string, after: number, until: number): TelemetrySamples;
}

/** Lookup key of the telemetry source. */
export const TelemetrySource = capability<TelemetrySource>('mc.TelemetrySource');

/** One point of one satellite: what a chart shows. */
export interface TelemetryChannel {
  readonly satellite: Satellite;
  readonly point: TelemetryPoint;
}

/** Lookup key of telemetry channels: nodes of telemetry points carry them. */
export const TelemetryChannel = capability<TelemetryChannel>('mc.TelemetryChannel');

/** The folder of actions in the context menu of a telemetry point. */
export const TELEMETRY_ACTIONS_FOLDER = 'Mission/Telemetry/Actions';

/** What the limits of `point` say about `value`. */
export function conditionOf(point: TelemetryPoint, value: number): Condition {
  const { alarmLow, warningLow, warningHigh, alarmHigh } = point.limits ?? {};
  const below = (limit: number | undefined) => limit !== undefined && value < limit;
  const above = (limit: number | undefined) => limit !== undefined && value > limit;
  if (below(alarmLow) || above(alarmHigh)) return 'alarm';
  if (below(warningLow) || above(warningHigh)) return 'warning';
  return 'nominal';
}

/** What to show for `value`: the same value in the unit that the operator reads. */
export function toDisplay(point: TelemetryPoint, value: number): number {
  const display = point.display;
  return display ? value * display.factor + display.offset : value;
}

/** The value behind a shown one: the inverse of {@link toDisplay}. */
export function fromDisplay(point: TelemetryPoint, shown: number): number {
  const display = point.display;
  return display ? (shown - display.offset) / display.factor : shown;
}

/** A value with its unit, or the name of its state. `'No data'` for `NaN`. */
export function formatValue(point: TelemetryPoint, value: number): string {
  if (Number.isNaN(value)) return 'No data';
  if (point.states) return point.states[Math.round(value)] ?? String(value);
  const number = toDisplay(point, value).toFixed(point.decimals);
  const unit = point.display?.unit ?? point.unit;
  return unit ? `${number} ${unit}` : number;
}

/** A condition in words. */
export function conditionName(condition: Condition): string {
  return { nominal: 'Nominal', warning: 'Warning', alarm: 'Alarm' }[condition];
}
