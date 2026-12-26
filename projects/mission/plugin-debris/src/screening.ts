import { Orbit, OrbitState, Vector3 } from '@mc/orbit';

const STEP = 60_000;
/** How exactly the time of an approach is known, in milliseconds. */
const PRECISION = 5;
/** Two low orbits close in at 16 km/s at most: further apart, they cannot meet within a step. */
const REACH = 1000;

const minus = (a: Vector3, b: Vector3): Vector3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vector3, b: Vector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const length = (a: Vector3) => Math.hypot(a.x, a.y, a.z);

/** The moment at which two orbits are closest. */
export interface Encounter {
  readonly time: number;
  /** Kilometres. */
  readonly distance: number;
  /** How far the other object passes above the satellite, in kilometres. Negative is below. */
  readonly above: number;
  /** Kilometres per second. */
  readonly speed: number;
}

/**
 * The positions of one orbit in steps of a minute, one step beyond both ends. The steps lie on
 * whole minutes, so spans that follow each other find what one long span finds.
 */
export class Track {
  readonly states: readonly (OrbitState | null)[];

  constructor(
    readonly orbit: Orbit,
    readonly from: number,
    readonly to: number,
  ) {
    const count = Math.ceil((to - from) / STEP);
    this.states = Array.from({ length: count + 2 }, (_, i) => orbit.stateAt(from + (i - 1) * STEP));
  }
}

/** Every time that `other` comes within `limit` kilometres of `satellite`, in both tracks' span. */
export function encounters(satellite: Track, other: Track, limit: number): Encounter[] {
  const distances = satellite.states.map((state, i) => {
    const second = other.states[i];
    return state && second ? length(minus(second.inertial, state.inertial)) : Infinity;
  });
  const found: Encounter[] = [];
  for (let i = 1; i < distances.length - 1; i++) {
    const [before = 0, here = 0, after = 0] = distances.slice(i - 1, i + 2);
    if (here > REACH || here > before || here >= after) continue;
    const middle = satellite.from + (i - 1) * STEP;
    const encounter = closest(satellite.orbit, other.orbit, middle - STEP, middle + STEP);
    if (encounter && encounter.distance <= limit) found.push(encounter);
  }
  return found;
}

function closest(satellite: Orbit, other: Orbit, from: number, to: number): Encounter | null {
  const distanceAt = (time: number) => {
    const [a, b] = [satellite.stateAt(time), other.stateAt(time)];
    return a && b ? length(minus(b.inertial, a.inertial)) : Infinity;
  };
  let [low, high] = [from, to];
  while (high - low > PRECISION) {
    const third = (high - low) / 3;
    if (distanceAt(low + third) < distanceAt(high - third)) high -= third;
    else low += third;
  }
  const time = Math.round((low + high) / 2);
  const [a, b] = [satellite.stateAt(time), other.stateAt(time)];
  if (!a || !b) return null;
  const offset = minus(b.inertial, a.inertial);
  return {
    time,
    distance: length(offset),
    above: dot(offset, a.inertial) / length(a.inertial),
    speed: length(minus(b.velocity, a.velocity)),
  };
}
