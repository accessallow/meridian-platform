import { capability } from '@meridian/core';
import { Alarm, Condition, conditionOf, Satellite, TelemetryPoint } from '@mc/model';
import { DebrisObject } from './debris-data';
import { Encounter } from './screening';

/** The id of the Close Approaches view. */
export const APPROACHES_VIEW = 'mc.debris.approaches';

/** The id of the action that shows an approach. */
export const SHOW_APPROACH = 'mc.debris.show';

/** Approaches further away than this, in kilometres, are of no interest. */
export const SCREENED = 25;

/** The distance at which an object passes: what makes an approach a warning or an alarm. */
export const MISS_DISTANCE: TelemetryPoint = {
  id: 'debris.distance',
  name: 'Close approach',
  subsystem: 'Orbit',
  unit: 'km',
  decimals: 2,
  limits: { alarmLow: 1, warningLow: 5 },
};

/** An object that will pass, or has passed, a satellite of the fleet. */
export interface Approach extends Encounter {
  readonly id: string;
  readonly satellite: Satellite;
  readonly object: DebrisObject;
}

/** Lookup key of approaches: rows of the Close Approaches view carry them. */
export const Approach = capability<Approach>('mc.debris.Approach');

/** How serious an approach is. */
export const riskOf = (approach: Approach): Condition =>
  conditionOf(MISS_DISTANCE, approach.distance);

/** Whether an alarm is about an approach. */
export const isAbout = (alarm: Alarm, approach: Approach): boolean =>
  alarm.report?.id === approach.id;
