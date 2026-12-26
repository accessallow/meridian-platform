import { Satellite } from '@mc/model';
import { Orbit } from './orbit';

const orbits = new WeakMap<Satellite, Orbit>();

/** The orbit of `satellite`, created once and shared by every view. */
export function orbitOf(satellite: Satellite): Orbit {
  let orbit = orbits.get(satellite);
  if (!orbit) {
    orbit = new Orbit(satellite.elements);
    orbits.set(satellite, orbit);
  }
  return orbit;
}
