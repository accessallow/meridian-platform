import { eciToEcf, eciToGeodetic, gstime, json2satrec, propagate, SatRec } from 'satellite.js';
import { OrbitalElements } from '@mc/model';

const DEGREES = 180 / Math.PI;
const EARTH_RADIUS = 6371;
const EQUATOR_RADIUS = 6378.137;
/** The square of the eccentricity of the WGS 84 ellipsoid. */
const FLATNESS = 0.00669437999014;
const DAY_MINUTES = 1440;
const DAY_MS = 86_400_000;
/** The J2000 epoch: noon on 1 January 2000. */
const J2000 = Date.UTC(2000, 0, 1, 12);

/** A vector in kilometres (positions) or without a unit (directions). */
export interface Vector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A place on the Earth, in degrees. */
export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** Where a satellite is at one time. */
export interface OrbitState extends GeoPoint {
  readonly time: number;
  /** Kilometres above the ellipsoid. */
  readonly altitude: number;
  /** Kilometres per second, relative to the stars. */
  readonly speed: number;
  /** Position in the frame that turns with the Earth, in kilometres. */
  readonly fixed: Vector3;
  /** Position in the frame that does not turn (TEME), in kilometres. */
  readonly inertial: Vector3;
  /** Velocity in the same frame, in kilometres per second. */
  readonly velocity: Vector3;
  /** Whether the Sun reaches it, or the Earth is in the way. */
  readonly sunlit: boolean;
}

/** An angle in degrees brought into -180 (inclusive) to 180. */
export function wrapLongitude(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

/** How far the Earth has turned at `time`, in radians (Greenwich mean sidereal time). */
export function earthRotation(time: number): number {
  return gstime(new Date(time));
}

/**
 * The Sun's right ascension and declination in radians, from the Astronomical Almanac's
 * low-precision formula: within about 0.01° between 1950 and 2050.
 */
function sunAngles(time: number): { readonly ascension: number; readonly declination: number } {
  const days = (time - J2000) / DAY_MS;
  const anomaly = (357.528 + 0.9856003 * days) / DEGREES;
  const longitude =
    (280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) /
    DEGREES;
  const obliquity = (23.439 - 0.0000004 * days) / DEGREES;
  return {
    ascension: Math.atan2(Math.cos(obliquity) * Math.sin(longitude), Math.cos(longitude)),
    declination: Math.asin(Math.sin(obliquity) * Math.sin(longitude)),
  };
}

/** The direction of the Sun in the frame that does not turn. */
function sunDirection(time: number): Vector3 {
  const { ascension, declination } = sunAngles(time);
  return {
    x: Math.cos(declination) * Math.cos(ascension),
    y: Math.cos(declination) * Math.sin(ascension),
    z: Math.sin(declination),
  };
}

/**
 * Whether a satellite is in the Earth's shadow, taken as a cylinder behind the Earth. For a low
 * orbit the real, slightly conical shadow begins and ends within seconds of it.
 */
export function inShadow(position: Vector3, sun: Vector3): boolean {
  const along = position.x * sun.x + position.y * sun.y + position.z * sun.z;
  if (along >= 0) return false;
  const distance = Math.hypot(position.x, position.y, position.z);
  return Math.sqrt(distance * distance - along * along) < EQUATOR_RADIUS;
}

/** An orbit propagated with the SGP4 model. */
export class Orbit {
  /** The time of one revolution, in minutes. */
  readonly period: number;
  private readonly record: SatRec;

  /** Throws if SGP4 cannot use the elements. */
  constructor(elements: OrbitalElements) {
    this.period = DAY_MINUTES / elements.meanMotion;
    this.record = json2satrec({
      OBJECT_NAME: 'MISSION',
      OBJECT_ID: '',
      EPOCH: elements.epoch.replace(/Z$/, ''),
      MEAN_MOTION: elements.meanMotion,
      ECCENTRICITY: elements.eccentricity,
      INCLINATION: elements.inclination,
      RA_OF_ASC_NODE: elements.raan,
      ARG_OF_PERICENTER: elements.argumentOfPerigee,
      MEAN_ANOMALY: elements.meanAnomaly,
      NORAD_CAT_ID: 0,
      ELEMENT_SET_NO: 0,
      BSTAR: elements.bstar,
      MEAN_MOTION_DOT: 0,
      MEAN_MOTION_DDOT: 0,
    });
    if (this.stateAt(Date.parse(elements.epoch)) === null) {
      throw new Error('SGP4 cannot propagate these orbital elements.');
    }
  }

  /** Where the satellite is at `time`, or `null` once SGP4 says that it has decayed. */
  stateAt(time: number): OrbitState | null {
    const date = new Date(time);
    const result = propagate(this.record, date);
    if (!result || Number.isNaN(result.position.x)) return null;
    const { position, velocity } = result;
    const rotation = gstime(date);
    const geodetic = eciToGeodetic(position, rotation);
    return {
      time,
      latitude: geodetic.latitude * DEGREES,
      longitude: wrapLongitude(geodetic.longitude * DEGREES),
      altitude: geodetic.height,
      speed: Math.hypot(velocity.x, velocity.y, velocity.z),
      fixed: eciToEcf(position, rotation),
      inertial: position,
      velocity,
      sunlit: !inShadow(position, sunDirection(time)),
    };
  }

  /** States from `from` to `to` (inclusive) every `step` milliseconds. */
  statesBetween(from: number, to: number, step: number): OrbitState[] {
    const states: OrbitState[] = [];
    for (let time = from; time <= to; time += step) {
      const state = this.stateAt(time);
      if (state) states.push(state);
    }
    return states;
  }
}

/** The point on the Earth that has the Sun overhead at `time`. */
export function subsolarPoint(time: number): GeoPoint {
  const { ascension, declination } = sunAngles(time);
  return {
    latitude: declination * DEGREES,
    longitude: wrapLongitude((ascension - earthRotation(time)) * DEGREES),
  };
}

/**
 * How far from the point below it a satellite can be seen at `minElevation` degrees or higher,
 * as an angle at the Earth's centre in degrees.
 */
export function coverageAngle(altitude: number, minElevation: number): number {
  const elevation = minElevation / DEGREES;
  const ratio = (EARTH_RADIUS / (EARTH_RADIUS + altitude)) * Math.cos(elevation);
  return (Math.acos(ratio) - elevation) * DEGREES;
}

/** The point `distance` degrees of arc from `from`, in the direction `bearing` (from north). */
export function pointAt(from: GeoPoint, bearing: number, distance: number): GeoPoint {
  const lat = from.latitude / DEGREES;
  const b = bearing / DEGREES;
  const d = distance / DEGREES;
  const sinLat = Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(b);
  const latitude = Math.asin(Math.min(1, Math.max(-1, sinLat)));
  const turn = Math.atan2(
    Math.sin(b) * Math.sin(d) * Math.cos(lat),
    Math.cos(d) - Math.sin(lat) * sinLat,
  );
  return {
    latitude: latitude * DEGREES,
    longitude: wrapLongitude(from.longitude + turn * DEGREES),
  };
}

/** The angle between two points at the Earth's centre, in degrees. */
export function arcBetween(a: GeoPoint, b: GeoPoint): number {
  const [la, lb] = [a.latitude / DEGREES, b.latitude / DEGREES];
  const dLat = lb - la;
  const dLon = (b.longitude - a.longitude) / DEGREES;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h))) * DEGREES;
}

/** A circle around `centre` with a radius in degrees of arc, as a closed ring of points. */
export function circleAround(centre: GeoPoint, radius: number, points = 72): GeoPoint[] {
  return Array.from({ length: points + 1 }, (_, i) => pointAt(centre, (i * 360) / points, radius));
}

/** The latitude at which day meets night at `longitude`, given the {@link subsolarPoint}. */
export function terminatorLatitude(sun: GeoPoint, longitude: number): number {
  // At an equinox the terminator runs along the meridians; keep the division finite.
  const declination = (Math.abs(sun.latitude) < 0.01 ? 0.01 : sun.latitude) / DEGREES;
  const hourAngle = (longitude - sun.longitude) / DEGREES;
  return Math.atan(-Math.cos(hourAngle) / Math.tan(declination)) * DEGREES;
}

/** The direction and the distance in which a satellite is seen from a place. */
export interface Look {
  /** Degrees from north, clockwise, 0 to 360. */
  readonly azimuth: number;
  /** Degrees above the horizon. Negative is below. */
  readonly elevation: number;
  /** In kilometres. */
  readonly range: number;
}

/**
 * Where a satellite is seen from a place on the ellipsoid. `altitude` is in kilometres.
 */
export function lookAt(
  place: GeoPoint & { readonly altitude?: number },
  satellite: Pick<OrbitState, 'fixed'>,
): Look {
  const [lat, lon] = [place.latitude / DEGREES, place.longitude / DEGREES];
  const altitude = place.altitude ?? 0;
  const up = {
    x: Math.cos(lat) * Math.cos(lon),
    y: Math.cos(lat) * Math.sin(lon),
    z: Math.sin(lat),
  };
  const curve = EQUATOR_RADIUS / Math.sqrt(1 - FLATNESS * up.z * up.z);
  const { fixed } = satellite;
  const x = fixed.x - (curve + altitude) * up.x;
  const y = fixed.y - (curve + altitude) * up.y;
  const z = fixed.z - (curve * (1 - FLATNESS) + altitude) * up.z;
  const range = Math.hypot(x, y, z);
  const east = -Math.sin(lon) * x + Math.cos(lon) * y;
  const north = -Math.sin(lat) * (Math.cos(lon) * x + Math.sin(lon) * y) + Math.cos(lat) * z;
  return {
    azimuth: (Math.atan2(east, north) * DEGREES + 360) % 360,
    elevation: Math.asin((x * up.x + y * up.y + z * up.z) / range) * DEGREES,
    range,
  };
}

/** How high a satellite stands above the horizon of a place, in degrees. Negative is below. */
export function elevationOf(
  satellite: OrbitState,
  place: GeoPoint & { readonly altitude?: number },
): number {
  return lookAt(place, satellite).elevation;
}

/**
 * How far a burn along the track moves a satellite within `seconds`, in kilometres from where it
 * would have been: the Clohessy-Wiltshire equations for a circular orbit. `speed` is in metres
 * per second and `motion` in radians per second.
 */
export function driftAfterBurn(
  speed: number,
  motion: number,
  seconds: number,
): { readonly along: number; readonly radial: number } {
  const angle = motion * seconds;
  return {
    along: ((speed / motion) * (4 * Math.sin(angle) - 3 * angle)) / 1000,
    radial: ((2 * speed) / motion) * ((1 - Math.cos(angle)) / 1000),
  };
}
