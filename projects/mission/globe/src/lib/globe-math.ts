import { GeoPoint, Vector3 } from '@mc/orbit';

/** The globe is drawn with the Earth's radius as its unit. */
const EARTH_RADIUS = 6371;

/** The direction of a place from the Earth's centre: x at 0° E, y at 90° E, z at the North Pole. */
export function directionOf(point: GeoPoint, length = 1): Vector3 {
  const latitude = (point.latitude * Math.PI) / 180;
  const longitude = (point.longitude * Math.PI) / 180;
  return {
    x: Math.cos(latitude) * Math.cos(longitude) * length,
    y: Math.cos(latitude) * Math.sin(longitude) * length,
    z: Math.sin(latitude) * length,
  };
}

/** A position in kilometres, in globe units. */
export function toGlobe(position: Vector3): Vector3 {
  return {
    x: position.x / EARTH_RADIUS,
    y: position.y / EARTH_RADIUS,
    z: position.z / EARTH_RADIUS,
  };
}

/** Whether the Earth hides `point` from `eye` (both in globe units). */
export function hiddenByEarth(eye: Vector3, point: Vector3): boolean {
  const d = { x: point.x - eye.x, y: point.y - eye.y, z: point.z - eye.z };
  const a = d.x * d.x + d.y * d.y + d.z * d.z;
  const b = eye.x * d.x + eye.y * d.y + eye.z * d.z;
  const c = eye.x * eye.x + eye.y * eye.y + eye.z * eye.z - 1;
  const discriminant = b * b - a * c;
  if (discriminant <= 0) return false;
  const nearest = (-b - Math.sqrt(discriminant)) / a;
  return nearest > 0 && nearest < 1;
}

/** A place on the screen, in CSS pixels, and whether the Earth is in front of it. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
  readonly hidden: boolean;
}

/** Something on the screen that can be picked, in CSS pixels. */
export interface PickTarget<T> {
  readonly value: T;
  readonly x: number;
  readonly y: number;
}

/** The target nearest to (`x`, `y`), if one is within `reach` pixels. */
export function nearestTarget<T>(
  targets: readonly PickTarget<T>[],
  x: number,
  y: number,
  reach = 18,
): T | null {
  let best: T | null = null;
  let distance = reach;
  for (const target of targets) {
    const d = Math.hypot(target.x - x, target.y - y);
    if (d <= distance) {
      best = target.value;
      distance = d;
    }
  }
  return best;
}

/**
 * The view direction `share` (0 to 1) of the way from `from` to `to`, turning around the Earth's
 * axis and tilting, never rolling. Both are `[longitude, latitude]` in radians.
 */
export function turnBetween(
  from: readonly [number, number],
  to: readonly [number, number],
  share: number,
): [number, number] {
  const full = 2 * Math.PI;
  const turn = ((((to[0] - from[0] + Math.PI) % full) + full) % full) - Math.PI;
  const eased = share * share * (3 - 2 * share);
  return [from[0] + turn * eased, from[1] + (to[1] - from[1]) * eased];
}

/** The speed of a satellite in low orbit, in globe units a second. */
const ORBITAL_SPEED = 7.8 / EARTH_RADIUS;
/** The smallest movement worth drawing again, in CSS pixels. */
const VISIBLE_MOVE = 0.25;

/**
 * The mission time, in milliseconds, in which a satellite moves a quarter of a pixel at most, on a
 * canvas `height` pixels high seen from `distance` with a vertical field of view of `fov` degrees.
 * At real-time speed that is about a second, so most frames need no drawing.
 */
export function visibleStep(height: number, fov: number, distance: number): number {
  const nearest = Math.max(0.1, distance - 1.1);
  const pixelsPerUnit = Math.max(1, height) / (2 * Math.tan((fov * Math.PI) / 360) * nearest);
  return (VISIBLE_MOVE / (pixelsPerUnit * ORBITAL_SPEED)) * 1000;
}
