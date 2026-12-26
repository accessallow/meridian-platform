import { OrbitalElements } from '@mc/model';
import { Orbit } from './orbit';
import { passesOver } from './passes';

const time = (clock: string) => Date.parse(`2027-01-15T${clock}Z`);

function orbit(
  inclination: number,
  raan: number,
  meanAnomaly: number,
  meanMotion: number,
): OrbitalElements {
  return {
    epoch: '2027-01-15T06:00:00Z',
    inclination,
    raan,
    eccentricity: 0.0011,
    argumentOfPerigee: 90,
    meanAnomaly,
    meanMotion,
    bstar: 0.00003,
  };
}

const POLAR = orbit(97.8, 335, 0, 14.89);
const HIGH = orbit(66, 140, 210, 13.2);
const NORTH = { latitude: 69.6, longitude: 19.2, altitude: 0.1 };
const ANDES = { latitude: -33.1, longitude: -70.7, altitude: 0.7 };

/**
 * Computed with an independent library, Skyfield 1.55 (`EarthSatellite.find_events` at 5°), for
 * 06:00 to 18:00: start, highest, end and the elevation there.
 */
const REFERENCE: readonly [string, OrbitalElements, typeof NORTH, string][] = [
  [
    'a polar orbit over the far north',
    POLAR,
    NORTH,
    `07:32:34 07:36:30 07:40:27 15.97
     09:06:47 09:11:07 09:15:29 20.90
     10:41:10 10:46:08 10:51:06 40.95
     12:16:37 12:21:47 12:26:59 69.59
     13:53:46 13:58:16 14:02:47 21.93
     15:33:45 15:35:40 15:37:35 6.64`,
  ],
  [
    'a polar orbit over the south',
    POLAR,
    ANDES,
    `06:28:36 06:33:32 06:38:33 36.46
     08:05:30 08:09:21 08:13:16 14.45`,
  ],
  [
    'a higher orbit over the far north',
    HIGH,
    NORTH,
    `06:37:25 06:46:01 06:54:37 68.08
     08:29:30 08:37:55 08:46:20 52.81
     10:21:31 10:29:08 10:36:45 29.75
     12:14:00 12:19:17 12:24:34 12.46`,
  ],
];

describe('passesOver', () => {
  it.each(REFERENCE)(
    'agrees with an independent library for %s',
    (_, elements, place, expected) => {
      const until = place === ANDES ? time('12:00:00') : time('18:00:00');
      // The reference has whole passes only, not one under way at the start.
      const passes = passesOver(new Orbit(elements), place, 5, time('06:00:00'), until).filter(
        (p) => p.start >= time('06:00:00'),
      );
      const rows = expected.split('\n').map((row) => row.trim().split(' '));
      expect(passes).toHaveLength(rows.length);
      passes.forEach((pass, i) => {
        const [start = '', peak = '', end = '', elevation = ''] = rows[i] ?? [];
        // Whole seconds, and up to one more for the Earth's rotation, which is modelled differently.
        expect(Math.abs(pass.start - time(start))).toBeLessThan(2000);
        expect(Math.abs(pass.peak - time(peak))).toBeLessThan(2000);
        expect(Math.abs(pass.end - time(end))).toBeLessThan(2000);
        expect(Math.abs(pass.maxElevation - Number(elevation))).toBeLessThan(0.1);
      });
    },
  );

  it('includes a pass under way at either end, and nothing outside', () => {
    const polar = new Orbit(POLAR);
    const starts = (from: string, until: string) =>
      passesOver(polar, ANDES, 5, time(from), time(until)).length;
    expect(starts('06:33:00', '06:34:00')).toBe(1);
    expect(starts('06:38:00', '07:00:00')).toBe(1);
    expect(starts('06:00:00', '06:29:00')).toBe(1);
    expect(starts('06:39:00', '08:05:00')).toBe(0);
  });

  it('finds a pass of a few seconds', () => {
    const polar = new Orbit(POLAR);
    const [pass] = passesOver(polar, NORTH, 6.6, time('15:00:00'), time('16:00:00'));
    expect(pass && pass.end - pass.start).toBeLessThan(40_000);
    expect(passesOver(polar, NORTH, 7, time('15:00:00'), time('16:00:00'))).toEqual([]);
  });

  it('ends a pass that never does after the longest time it looks for', () => {
    const [pass] = passesOver(new Orbit(HIGH), NORTH, -90, time('06:00:00'), time('07:00:00'));
    expect(pass && pass.end - pass.start).toBeLessThanOrEqual(92 * 60_000);
  });
});
