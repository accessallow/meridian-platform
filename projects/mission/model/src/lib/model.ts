import { Signal } from '@angular/core';
import { capability } from '@meridian/core';

/**
 * Mean orbital elements in the form SGP4 takes them, as published in orbit data messages.
 * Angles are in degrees.
 */
export interface OrbitalElements {
  /** ISO time the elements describe, in UTC. */
  readonly epoch: string;
  readonly inclination: number;
  /** Right ascension of the ascending node. */
  readonly raan: number;
  readonly eccentricity: number;
  readonly argumentOfPerigee: number;
  readonly meanAnomaly: number;
  /** Revolutions per day. */
  readonly meanMotion: number;
  /** The drag term, per Earth radius. */
  readonly bstar: number;
}

/** A satellite of the fleet. */
export interface Satellite {
  readonly id: string;
  readonly name: string;
  /** What it does, for example `'Optical imaging'`. */
  readonly payload: string;
  /** ISO date (`YYYY-MM-DD`). */
  readonly launched: string;
  /** In kilograms. */
  readonly mass: number;
  readonly elements: OrbitalElements;
}

/** A ground station that contacts satellites. */
export interface GroundStation {
  readonly id: string;
  readonly name: string;
  /** Degrees north. */
  readonly latitude: number;
  /** Degrees east, -180 to 180. */
  readonly longitude: number;
  /** Kilometres above the ellipsoid. */
  readonly altitude: number;
  /** The lowest elevation, in degrees, at which it can hold a contact. */
  readonly minElevation: number;
}

/** Lookup key of satellites: nodes, views and the global context carry them. */
export const Satellite = capability<Satellite>('mc.Satellite');
/** Lookup key of ground stations. */
export const GroundStation = capability<GroundStation>('mc.GroundStation');

/** The fleet and the stations that serve it. */
export interface Fleet {
  /** Who operates it, for example shown as the root of the Fleet view. */
  readonly operator: string;
  readonly satellites: Signal<readonly Satellite[]>;
  readonly stations: Signal<readonly GroundStation[]>;
}

/** Lookup key of the fleet. */
export const Fleet = capability<Fleet>('mc.Fleet');

/** How many mission seconds pass in one real second. */
export const CLOCK_RATES = [1, 10, 60] as const;

/** One of {@link CLOCK_RATES}. */
export type ClockRate = (typeof CLOCK_RATES)[number];

/**
 * Mission time: every module reads the time here and never from `Date`. It starts at a fixed
 * date, and it can pause and run faster than real time.
 */
export interface MissionClock {
  /** Mission time in epoch milliseconds, updated a few times a second. */
  readonly time: Signal<number>;
  readonly rate: Signal<ClockRate>;
  readonly paused: Signal<boolean>;
  /** Mission time at this instant, for animation. Not reactive. */
  now(): number;
  setRate(rate: ClockRate): void;
  setPaused(paused: boolean): void;
}

/** Lookup key of the mission clock. */
export const MissionClock = capability<MissionClock>('mc.MissionClock');

/**
 * The satellite the operator is working with. It follows the selection of whichever view is
 * active and outlives it, so every view can show the same satellite.
 */
export interface MissionFocus {
  /** `null` only while there is no fleet. */
  readonly satellite: Signal<Satellite | null>;
  /**
   * The satellite as a node, for a view's `activatedNodes`: that is how a view that is not an
   * explorer gives the Properties view and the actions their context.
   */
  readonly node: Signal<object | null>;
  select(satellite: Satellite): void;
}

/** Lookup key of the mission focus. */
export const MissionFocus = capability<MissionFocus>('mc.MissionFocus');

/** The folder of actions in a satellite's context menu. */
export const SATELLITE_ACTIONS_FOLDER = 'Mission/Satellite/Actions';

/** Formats mission time as `YYYY-MM-DD HH:MM:SS`, in UTC. */
export function formatMissionTime(time: number): string {
  return new Date(time).toISOString().slice(0, 19).replace('T', ' ');
}

/** Formats a latitude or longitude, for example `12.3° N`. */
export function formatDegrees(value: number, axis: 'latitude' | 'longitude'): string {
  const rounded = Math.abs(value).toFixed(1);
  const [positive, negative] = axis === 'latitude' ? ['N', 'S'] : ['E', 'W'];
  return `${rounded}° ${value < 0 && rounded !== '0.0' ? negative : positive}`;
}
