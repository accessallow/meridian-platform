/*
 * Public API surface of @mc/orbit.
 */

export { orbitModule } from './lib/orbit-module';
export {
  arcBetween,
  circleAround,
  coverageAngle,
  earthRotation,
  elevationOf,
  Orbit,
  pointAt,
  subsolarPoint,
  terminatorLatitude,
  wrapLongitude,
  type GeoPoint,
  type OrbitState,
  type Vector3,
} from './lib/orbit';
export { orbitOf } from './lib/orbit-cache';
export { passesOver, type PassWindow } from './lib/passes';
