import { conditionOf } from '@mc/model';
import { FleetSimulation, HEATER_FAULT, STEP_MS } from './fleet-simulation';
import { SATELLITES } from './fleet-data';
import { SampleRing } from './sample-ring';
import { MISSION_START } from './simulation-clock';
import { noise } from './spacecraft';
import { TELEMETRY_POINTS } from './telemetry-points';

const MINUTE = 60_000;
/** For the tests that simulate hours: with coverage, on a busy machine, they take a while. */
const LONG = 60_000;
const at = (minutes: number) => MISSION_START + minutes * MINUTE;

/** The mission minute of the first sample of Kestrel 1's battery below `limit`. */
function firstBelow(simulation: FleetSimulation, limit: number): number {
  const { times, values } = simulation.samples('kestrel-1', 'power.charge', at(0), Infinity);
  const i = values.findIndex((v) => v < limit);
  return ((times[i] ?? NaN) - MISSION_START) / MINUTE;
}

describe('FleetSimulation', () => {
  it(
    'gives the same samples however it is moved on',
    () => {
      const [steady, jumpy] = [new FleetSimulation(), new FleetSimulation()];
      for (let minute = 0; minute <= 40; minute += 0.1) steady.advanceTo(at(minute));
      steady.advanceTo(at(40));
      expect(jumpy.advanceTo(at(40))).toBe(true);
      expect(jumpy.advanceTo(at(40) + STEP_MS / 2)).toBe(false);
      for (const { id } of TELEMETRY_POINTS) {
        const [a, b] = [steady, jumpy].map((s) => s.samples('kestrel-1', id, at(-60), at(40)));
        expect(a?.times.length).toBe((100 * MINUTE) / STEP_MS);
        expect(a).toEqual(b);
      }
    },
    LONG,
  );

  it(
    'keeps a healthy fleet within its limits for a whole day',
    () => {
      const simulation = new FleetSimulation([]);
      const beyond = new Set<string>();
      for (let hour = 2; hour <= 24; hour += 2) {
        simulation.advanceTo(at(hour * 60));
        for (const satellite of SATELLITES) {
          for (const point of TELEMETRY_POINTS) {
            const { values } = simulation.samples(
              satellite.id,
              point.id,
              at((hour - 2) * 60),
              at(hour * 60),
            );
            if (values.some((v) => conditionOf(point, v) !== 'nominal')) {
              beyond.add(`${satellite.name}: ${point.name}`);
            }
          }
        }
      }
      expect([...beyond]).toEqual([]);
    },
    LONG,
  );

  it('drains the battery of Kestrel 1 after the fault, before its next contact', () => {
    const simulation = new FleetSimulation();
    simulation.advanceTo(at(35));
    // Yellow, then red, with time left before Sierra Alta comes into view at 06:28:45.
    expect(firstBelow(simulation, 65)).toBeGreaterThan(15);
    expect(firstBelow(simulation, 65)).toBeLessThan(21);
    expect(firstBelow(simulation, 55)).toBeLessThan(26);
    const contact = simulation.samples('kestrel-1', 'comms.signal', at(10), at(35));
    const first = contact.times[contact.values.findIndex((v) => !Number.isNaN(v))] ?? NaN;
    expect((first - MISSION_START) / MINUTE).toBeCloseTo(28.8, 0);
    expect(simulation.latest('kestrel-1', 'thermal.heater')).toBe(1);
    expect(simulation.latest('kestrel-2', 'power.charge')).toBeGreaterThan(65);
  });

  it(
    'goes into safe mode if nobody helps, and recovers if somebody does',
    () => {
      const repair = {
        at: at(110),
        satelliteId: 'kestrel-1',
        apply: (craft: Parameters<typeof HEATER_FAULT.apply>[0]) => {
          craft.heaterStuck = false;
        },
      };
      const simulation = new FleetSimulation([HEATER_FAULT, repair]);
      simulation.advanceTo(at(109));
      expect(simulation.latest('kestrel-1', 'computer.safe')).toBe(1);
      expect(simulation.latest('kestrel-1', 'payload.recording')).toBe(0);
      simulation.advanceTo(at(260));
      expect(simulation.latest('kestrel-1', 'computer.safe')).toBe(0);
      expect(simulation.latest('kestrel-1', 'power.charge')).toBeGreaterThan(65);
    },
    LONG,
  );

  it('has nothing to say about what it does not know', () => {
    const simulation = new FleetSimulation([]);
    expect(simulation.latest('nobody', 'power.charge')).toBeNaN();
    expect(simulation.latest('kestrel-1', 'nothing')).toBeNaN();
    expect(simulation.samples('nobody', 'power.charge', 0, Infinity).times).toHaveLength(0);
    expect(simulation.samples('kestrel-1', 'nothing', 0, Infinity).values).toHaveLength(0);
  });
});

describe('SampleRing', () => {
  it('keeps the newest samples and reads any part of them', () => {
    const ring = new SampleRing(['a'], 4, 10);
    expect(ring.latest('a')).toBeNaN();
    expect(ring.read('a', -Infinity, Infinity).times).toHaveLength(0);
    for (let i = 1; i <= 6; i++) ring.push(i * 10, { a: i });
    const read = (after: number, until: number) => {
      const { times, values } = ring.read('a', after, until);
      expect([...times]).toEqual([...values].map((v) => v * 10));
      return [...values];
    };
    expect(read(-Infinity, Infinity)).toEqual([3, 4, 5, 6]);
    expect(read(40, 60)).toEqual([5, 6]);
    expect(read(35, 55)).toEqual([4, 5]);
    expect(read(60, 60)).toEqual([]);
    expect(read(90, 100)).toEqual([]);
    ring.push(70, {});
    expect(ring.latest('a')).toBeNaN();
  });
});

describe('noise', () => {
  it('is repeatable, bounded and centred', () => {
    const values = Array.from({ length: 5000 }, (_, i) => noise(7, i));
    expect(noise(7, 42)).toBe(values[42]);
    expect(noise(8, 42)).not.toBe(values[42]);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(-1);
    expect(Math.abs(values.reduce((a, b) => a + b) / values.length)).toBeLessThan(0.05);
  });
});
