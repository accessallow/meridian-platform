import { Satellite } from '@mc/model';
import {
  arcBetween,
  circleAround,
  coverageAngle,
  driftAfterBurn,
  elevationOf,
  inShadow,
  lookAt,
  Orbit,
  pointAt,
  subsolarPoint,
  terminatorLatitude,
  wrapLongitude,
} from './orbit';
import { orbitOf } from './orbit-cache';

/**
 * Satellite 00005 of the SGP4 verification set published with "Revisiting Spacetrack Report #3"
 * (Vallado and others, 2006). Positions are TEME kilometres, by minutes after the epoch.
 */
const VERIFICATION = {
  elements: {
    epoch: '2000-06-27T18:50:19.733568Z',
    inclination: 34.2682,
    raan: 348.7242,
    eccentricity: 0.1859667,
    argumentOfPerigee: 331.7664,
    meanAnomaly: 19.3264,
    meanMotion: 10.82419157,
    bstar: 0.000028098,
  },
  positions: [
    [0, 7022.46529266, -1400.08296755, 0.03995155],
    [360, -7154.03120202, -3783.17682504, -3536.19412294],
  ],
} as const;

const EPOCH = Date.parse('2027-01-15T06:00:00Z');
const SUN_SYNCHRONOUS = {
  epoch: '2027-01-15T06:00:00Z',
  inclination: 97.8,
  raan: 40,
  eccentricity: 0.0012,
  argumentOfPerigee: 90,
  meanAnomaly: 0,
  meanMotion: 14.89,
  bstar: 0.00004,
};

describe('Orbit', () => {
  it('matches the published SGP4 verification vectors', () => {
    const orbit = new Orbit(VERIFICATION.elements);
    const epoch = Date.parse(VERIFICATION.elements.epoch);
    for (const [minutes, x, y, z] of VERIFICATION.positions) {
      const state = orbit.stateAt(epoch + minutes * 60_000);
      if (!state) throw new Error('decayed');
      // A Date holds whole milliseconds, in which this satellite moves about 8 metres.
      const { inertial } = state;
      expect(Math.hypot(inertial.x - x, inertial.y - y, inertial.z - z)).toBeLessThan(0.02);
    }
  });

  it('keeps a low orbit at its height, speed and latitudes', () => {
    const orbit = new Orbit(SUN_SYNCHRONOUS);
    expect(orbit.period).toBeCloseTo(96.7, 1);
    const states = orbit.statesBetween(EPOCH, EPOCH + orbit.period * 60_000, 60_000);
    expect(states).toHaveLength(97);
    for (const state of states) {
      // The mean orbit is 601 km above the equator's radius. The eccentricity and the Earth's
      // bulge each move it by some 10 km, and the ellipsoid is 21 km lower at the poles.
      expect(state.altitude).toBeGreaterThan(580);
      expect(state.altitude).toBeLessThan(645);
      expect(state.speed).toBeCloseTo(7.56, 1);
      expect(Math.abs(state.longitude)).toBeLessThanOrEqual(180);
    }
    const highest = Math.max(...states.map((s) => s.latitude));
    expect(highest).toBeGreaterThan(80);
    expect(highest).toBeLessThan(83);
  });

  it('spends about a third of a noon orbit in the Earth’s shadow', () => {
    const sun = subsolarPoint(EPOCH);
    const orbit = new Orbit({ ...SUN_SYNCHRONOUS, inclination: 10 });
    const states = orbit.statesBetween(EPOCH, EPOCH + orbit.period * 60_000, 60_000);
    const dark = states.filter((s) => !s.sunlit);
    expect(dark.length / states.length).toBeGreaterThan(0.25);
    expect(dark.length / states.length).toBeLessThan(0.42);
    // Shadow is on the side of the Earth away from the Sun.
    const middle = dark[Math.floor(dark.length / 2)];
    if (!middle) throw new Error('no eclipse');
    expect(arcBetween(middle, sun)).toBeGreaterThan(90);
  });

  it('puts only what is behind the Earth, and close to its axis, in shadow', () => {
    const sun = { x: 1, y: 0, z: 0 };
    expect(inShadow({ x: 7000, y: 0, z: 0 }, sun)).toBe(false);
    expect(inShadow({ x: -7000, y: 0, z: 0 }, sun)).toBe(true);
    expect(inShadow({ x: -2500, y: 6300, z: 0 }, sun)).toBe(true);
    expect(inShadow({ x: -2500, y: 6500, z: 0 }, sun)).toBe(false);
  });

  it('rejects elements that SGP4 cannot use', () => {
    expect(() => new Orbit({ ...SUN_SYNCHRONOUS, eccentricity: 1.5 })).toThrow(/cannot propagate/);
  });
});

describe('the Sun', () => {
  it('is overhead at the tropics at the solstices and the equator at the equinoxes', () => {
    expect(subsolarPoint(Date.parse('2027-06-21T12:00:00Z')).latitude).toBeCloseTo(23.4, 1);
    expect(subsolarPoint(Date.parse('2027-12-22T12:00:00Z')).latitude).toBeCloseTo(-23.4, 1);
    const equinox = subsolarPoint(Date.parse('2027-03-20T20:25:00Z'));
    expect(Math.abs(equinox.latitude)).toBeLessThan(0.05);
  });

  it('is over Greenwich at noon, within the equation of time', () => {
    expect(Math.abs(subsolarPoint(Date.parse('2027-04-15T12:00:00Z')).longitude)).toBeLessThan(0.5);
    // Early November: the Sun is about 16 minutes (4 degrees) ahead of the clock.
    expect(subsolarPoint(Date.parse('2027-11-03T12:00:00Z')).longitude).toBeCloseTo(-4.1, 0);
  });

  it('is on the horizon along the terminator', () => {
    for (const time of ['2027-01-15T06:00:00Z', '2027-06-21T17:30:00Z', '2027-03-20T20:25:00Z']) {
      const sun = subsolarPoint(Date.parse(time));
      for (const longitude of [-170, -60, 0, 45, 130]) {
        const latitude = terminatorLatitude(sun, longitude);
        expect(arcBetween(sun, { latitude, longitude })).toBeCloseTo(90, 1);
      }
    }
  });
});

describe('geometry', () => {
  it('wraps longitudes', () => {
    expect([190, -190, 540, 0, -180].map(wrapLongitude)).toEqual([-170, 170, -180, 0, -180]);
  });

  it('measures arcs and finds points along them', () => {
    const from = { latitude: 10, longitude: 175 };
    const to = pointAt(from, 90, 20);
    expect(arcBetween(from, to)).toBeCloseTo(20, 6);
    expect(to.longitude).toBeLessThan(-160);
    expect(pointAt({ latitude: 0, longitude: 0 }, 0, 90).latitude).toBeCloseTo(90, 4);
  });

  it('draws a closed circle, over a pole too', () => {
    const centre = { latitude: 85, longitude: 20 };
    const ring = circleAround(centre, 15);
    expect(ring).toHaveLength(73);
    for (const point of ring) expect(arcBetween(centre, point)).toBeCloseTo(15, 6);
  });

  it('knows how far a satellite is visible', () => {
    // From 600 km the horizon is about 24 degrees of arc away.
    expect(coverageAngle(600, 0)).toBeCloseTo(23.9, 1);
    expect(coverageAngle(600, 10)).toBeLessThan(coverageAngle(600, 5));
  });
});

describe('orbitOf', () => {
  it('creates the orbit of a satellite once', () => {
    const satellite: Satellite = {
      id: 'one',
      name: 'One',
      payload: '',
      launched: '2000-06-27',
      mass: 1,
      elements: VERIFICATION.elements,
    };
    expect(orbitOf(satellite)).toBe(orbitOf(satellite));
    expect(orbitOf({ ...satellite })).not.toBe(orbitOf(satellite));
  });
});

describe('a decaying orbit', () => {
  it('has no states after the satellite has come down', () => {
    const epoch = '2027-01-15T06:00:00Z';
    const orbit = new Orbit({
      ...VERIFICATION.elements,
      epoch,
      eccentricity: 0.001,
      meanMotion: 16.2,
      bstar: 0.01,
    });
    const start = Date.parse(epoch);
    const day = 86_400_000;
    expect(orbit.stateAt(start)).not.toBeNull();
    expect(orbit.stateAt(start + 60 * day)).toBeNull();
    const states = orbit.statesBetween(start, start + 60 * day, day);
    expect(states.length).toBeGreaterThan(0);
    expect(states.length).toBeLessThan(60);
  });
});

describe('elevationOf', () => {
  const state = new Orbit(VERIFICATION.elements).stateAt(Date.parse(VERIFICATION.elements.epoch));
  if (!state) throw new Error('no state');

  it('is 90° below the satellite, and falls below the horizon far away', () => {
    const { latitude, longitude } = state;
    expect(elevationOf(state, { latitude, longitude })).toBeCloseTo(90);
    expect(elevationOf(state, pointAt(state, 90, 120))).toBeLessThan(0);
  });

  it('agrees with the coverage circle', () => {
    for (const elevation of [0, 5, 30]) {
      const edge = pointAt(state, 45, coverageAngle(state.altitude, elevation));
      // The circle takes the Earth for a sphere, the elevation for an ellipsoid.
      expect(Math.abs(elevationOf(state, edge) - elevation)).toBeLessThan(0.5);
    }
  });
});

describe('lookAt', () => {
  const state = new Orbit(VERIFICATION.elements).stateAt(Date.parse(VERIFICATION.elements.epoch));
  if (!state) throw new Error('no state');

  it('gives the height as the range right below, and the way there from around it', () => {
    const { latitude, longitude, altitude } = state;
    expect(lookAt({ latitude, longitude }, state).range).toBeCloseTo(altitude, 0);
    for (const bearing of [0, 90, 180, 270]) {
      const { azimuth, range } = lookAt(pointAt(state, bearing, 3), state);
      const back = (bearing + 180) % 360;
      expect(Math.abs(((azimuth - back + 540) % 360) - 180)).toBeLessThan(3);
      expect(range).toBeGreaterThan(altitude);
    }
  });
});

describe('driftAfterBurn', () => {
  const motion = (2 * Math.PI) / 5760;

  it('comes back to the same height after one revolution, but behind', () => {
    const { along, radial } = driftAfterBurn(0.12, motion, 5760);
    expect(radial).toBeCloseTo(0);
    // Three times the way that the added speed alone would make, the other way.
    expect(along).toBeCloseTo((-3 * 0.12 * 5760) / 1000);
  });

  it('is highest half a revolution later, and turns round with the burn', () => {
    const up = driftAfterBurn(0.12, motion, 2880);
    const down = driftAfterBurn(-0.12, motion, 2880);
    expect(up.radial).toBeCloseTo((4 * 0.12) / motion / 1000);
    expect(down.radial).toBeCloseTo(-up.radial);
    expect(driftAfterBurn(0.12, motion, 0)).toEqual({ along: 0, radial: 0 });
  });
});
