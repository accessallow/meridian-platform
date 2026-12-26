import { OrbitalElements } from '@mc/model';
import { Orbit } from '@mc/orbit';
import { DEBRIS } from './debris-data';
import { encounters, Track } from './screening';

const START = Date.parse('2027-01-15T06:00:00Z');
const HOUR = 3_600_000;
const elements = (changes: Partial<OrbitalElements> = {}): OrbitalElements => ({
  epoch: '2027-01-15T06:00:00Z',
  inclination: 52,
  raan: 60,
  eccentricity: 0.0011,
  argumentOfPerigee: 90,
  meanAnomaly: 40,
  meanMotion: 15.05,
  bstar: 0.00003,
  ...changes,
});
const heron = new Orbit(elements());
const fragment = new Orbit(DEBRIS[0]?.elements ?? elements());

const search = (other: Orbit, from: number, to: number, limit = 25) =>
  encounters(new Track(heron, from, to), new Track(other, from, to), limit);

describe('encounters', () => {
  it('finds when two orbits are closest, and how far apart they are then', () => {
    const [found, ...more] = search(fragment, START, START + 3 * HOUR);
    if (!found) throw new Error('nothing found');
    expect(more).toEqual([]);
    expect(Math.abs(found.time - Date.parse('2027-01-15T07:12:00Z'))).toBeLessThan(50);
    expect(found.distance).toBeCloseTo(0.62, 2);
    expect(found.above).toBeCloseTo(0.31, 2);
    expect(found.speed).toBeCloseTo(3.57, 2);
    // Nowhere in the hour around it are they closer, by a search that takes no shortcut.
    for (let t = found.time - 2000; t <= found.time + 2000; t += 20) {
      const [a, b] = [heron.stateAt(t)?.inertial, fragment.stateAt(t)?.inertial];
      if (!a || !b) throw new Error('decayed');
      const distance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      expect(distance).toBeGreaterThanOrEqual(found.distance - 1e-6);
    }
  });

  it('finds the same in one long span and in many short ones', () => {
    const objects = DEBRIS.map((o) => new Orbit(o.elements));
    const long = objects.flatMap((o) => search(o, START, START + 6 * HOUR, 200));
    const short = objects.flatMap((o) =>
      Array.from({ length: 12 }, (_, i) => START + (i * HOUR) / 2).flatMap((from) =>
        search(o, from, from + HOUR / 2, 200),
      ),
    );
    expect(long.length).toBeGreaterThan(5);
    expect(short).toEqual(long);
  });

  it('leaves out what stays further away than the limit', () => {
    expect(search(fragment, START, START + 3 * HOUR, 0.5)).toEqual([]);
    expect(search(new Orbit(elements({ meanAnomaly: 220 })), START, START + HOUR)).toEqual([]);
  });
});
