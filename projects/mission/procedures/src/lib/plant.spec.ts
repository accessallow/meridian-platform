import { TelemetryPoint } from '@mc/model';
import { EQUIPMENT, equipmentOfCommand, OPERATOR, powerLines, STATION, trafficOf } from './plant';
import { parseProcedure } from './procedure';

const point = (id: string): TelemetryPoint => ({
  id,
  name: id,
  subsystem: '',
  unit: '',
  decimals: 0,
});
const terms = {
  points: ['power.charge', 'thermal.heater', 'comms.signal', 'power.load', 'other.thing'].map(
    point,
  ),
  commands: ['heater.reset', 'payload.off', 'system.ping'].map((id) => ({
    id,
    name: id,
    description: '',
  })),
};
const traffic = (line: string, contact = true) => {
  const [step] = parseProcedure(line, terms).steps;
  if (!step) throw new Error('no step');
  return trafficOf(step, contact);
};
const ends = (path: string | null | undefined) => {
  const places = (path ?? '').split(/[ML]/).filter(Boolean);
  return [places[0], places.at(-1)];
};

describe('trafficOf', () => {
  it('takes commands from the operator to what carries them out', () => {
    const reset = traffic('send heater.reset');
    expect([reset?.kind, reset?.equipment]).toEqual(['command', 'heater']);
    expect(ends(reset?.path)).toEqual(['78 402', '316 382']);
    expect(traffic('send payload.off')?.equipment).toBe('payload');
    expect(traffic('send system.ping')?.equipment).toBe('computer');
  });

  it('brings telemetry from where it is measured to the operator', () => {
    const charge = traffic('verify power.charge > 60 within 1 min');
    expect([charge?.kind, charge?.equipment]).toEqual(['telemetry', 'battery']);
    expect(ends(charge?.path)).toEqual(['480 74', '78 402']);
    expect(traffic('check comms.signal > 3')?.equipment).toBe('radio');
    expect(traffic('check power.charge > 60', false)).toMatchObject({
      equipment: 'battery',
      path: null,
      text: 'Latest telemetry from Battery: power.charge',
    });
    expect(traffic('check power.load < 1')?.equipment).toBe('bus');
    // What is not drawn is known to the computer.
    expect(traffic('check other.thing = 1')?.equipment).toBe('computer');
  });

  it('has nothing on the lines while the operator reads, decides or waits', () => {
    for (const line of ['note a', 'confirm a?', 'wait 1 min']) {
      expect(traffic(line)).toMatchObject({ kind: 'operator', path: null });
    }
    expect(traffic('wait contact')).toMatchObject({ kind: 'search', equipment: 'radio' });
    expect(traffic('send nothing')).toBeNull();
  });
});

describe('powerLines', () => {
  const lines = (values: Record<string, number>) =>
    Object.fromEntries(powerLines((id) => values[id] ?? NaN).map((l) => [l.id, l]));

  it('charges the battery in sunlight and empties it in the dark', () => {
    const sun = lines({ 'power.array': 500, 'power.current': 4 });
    expect([sun['array']?.on, sun['battery']?.on]).toEqual([true, true]);
    expect(ends(sun['battery']?.path)).toEqual(['480 250', '480 74']);
    const dark = lines({ 'power.array': 0, 'power.current': -4 });
    expect(dark['array']?.on).toBe(false);
    expect(ends(dark['battery']?.path)).toEqual(['480 74', '480 250']);
  });

  it('feeds what is switched on', () => {
    const on = lines({ 'thermal.heater': 1, 'payload.recording': 0 });
    expect([on['heater']?.on, on['payload']?.on]).toEqual([true, false]);
    expect(lines({})['heater']?.on).toBe(false);
  });
});

describe('the drawing', () => {
  it('has parts that do not touch', () => {
    const parts = [...EQUIPMENT, OPERATOR, STATION];
    for (const [i, a] of parts.entries()) {
      for (const b of parts.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r + 20);
      }
    }
    expect(equipmentOfCommand('').id).toBe('computer');
  });
});
