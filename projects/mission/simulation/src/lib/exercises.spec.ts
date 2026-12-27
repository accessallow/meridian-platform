import { EXERCISES } from './exercises';
import { FleetSimulation, STEP_MS } from './fleet-simulation';
import { MISSION_START } from './simulation-clock';

const MINUTE = 60_000;
vi.setConfig({ testTimeout: 30_000 });

/** The fleet with one exercise under way, and what an operator does about it. */
function practise(exerciseId: string) {
  const simulation = new FleetSimulation();
  const exercise = EXERCISES.find((e) => e.id === exerciseId);
  if (!exercise) throw new Error(`no exercise ${exerciseId}`);
  const { satelliteId } = exercise;
  simulation.begin(exercise);
  const pass = (minutes: number) => {
    simulation.advanceTo(simulation.now + minutes * MINUTE);
  };
  const step = () => {
    simulation.advanceTo(simulation.now + STEP_MS);
  };
  step();
  const value = (pointId: string) => simulation.latest(satelliteId, pointId);
  /** Goes on until `met`, for at most `minutes`. */
  const until = (met: () => boolean, minutes: number) => {
    const end = simulation.now + minutes * MINUTE;
    while (!met() && simulation.now < end) step();
    expect(met()).toBe(true);
  };
  const send = async (commandId: string) => {
    until(() => simulation.contact(satelliteId) !== null, 600);
    const reply = simulation.send(satelliteId, commandId);
    step();
    const { accepted, detail } = await reply;
    return `${accepted ? 'yes' : 'no'}: ${detail}`;
  };
  const systems = simulation.systems(satelliteId);
  if (!systems) throw new Error('no systems');
  return { pass, send, simulation, systems, until, value };
}

describe('the exercises', () => {
  it('leave the shift alone until one is started', () => {
    const simulation = new FleetSimulation();
    const [first] = EXERCISES;
    if (!first) throw new Error('no exercise');
    expect(EXERCISES.map((e) => simulation.hasBegun(e.id))).toEqual(Array(5).fill(false));
    expect(simulation.systems('heron-2')?.manoeuvre.state()).toBeNull();
    simulation.begin(first);
    simulation.advanceTo(simulation.now + STEP_MS);
    expect(simulation.hasBegun(first.id)).toBe(true);
  });

  it('give the same values however the clock ticks', () => {
    const [fine, coarse] = EXERCISES.slice(0, 2).map(() => new FleetSimulation());
    if (!fine || !coarse) throw new Error('no simulation');
    for (const simulation of [fine, coarse]) {
      for (const exercise of EXERCISES) simulation.begin(exercise);
    }
    const end = MISSION_START + 20 * MINUTE;
    for (let time = MISSION_START; time <= end; time += 700) fine.advanceTo(time);
    fine.advanceTo(end);
    coarse.advanceTo(end);
    for (const { satelliteId } of EXERCISES) {
      expect(fine.systems(satelliteId)?.values()).toEqual(coarse.systems(satelliteId)?.values());
    }
  });

  it('full-recorder: sends the files in two contacts, and deletes only what has arrived', async () => {
    const { send, systems, until, value } = practise('full-recorder');
    expect(value('payload.storage')).toBeGreaterThan(80);
    expect(await send('antenna.point')).toMatch(/^yes/);
    until(() => value('downlink.margin') > 1.5, 5);
    await send('downlink.start');
    // Priority 3 stays on board until somebody asks for it.
    until(() => value('downlink.sent') > 99.9, 300);
    const waiting = () =>
      (systems.downlink.recorder()?.files ?? []).filter((f) => f.state === 'waiting');
    expect(waiting().length).toBeGreaterThan(0);
    expect(waiting().every((f) => f.priority === 3)).toBe(true);
    await send('downlink.all');
    until(() => value('downlink.sent') > 99.9, 300);
    expect(value('downlink.damaged')).toBe(3);
    await send('downlink.repeat');
    until(() => value('downlink.damaged') === 0, 300);
    await send('downlink.stop');
    expect(await send('recorder.free')).toBe('yes: 60 files deleted');
    expect(value('payload.storage')).toBeLessThan(5);
  });

  it('safe-mode: refuses what is out of order, and comes back unit by unit', async () => {
    const { send, systems, until, value } = practise('safe-mode');
    until(() => value('computer.safe') === 1, 5);
    expect(systems.recovery.state().events).toEqual([]);
    await send('events.read');
    expect(systems.recovery.state().events.length).toBeGreaterThan(0);
    expect(await send('attitude.sun')).toMatch(/^no: The sun sensors disagree/);
    await send('sensor.exclude');
    await send('attitude.sun');
    until(() => value('attitude.sun') < 1, 15);
    expect(await send('safe.exit')).toBe('no: Heaters must work first');
    await send('heaters.auto');
    await send('wheels.on');
    until(() => value('computer.units') >= 13, 3);
    await send('tracker.on');
    until(() => value('attitude.error') < 0.05, 3);
    expect(await send('safe.exit')).toBe('yes: Safe mode left');
    await send('xband.on');
    until(() => value('computer.units') >= 16, 3);
    await send('camera.on');
    until(() => value('computer.units') >= 18, 3);
    expect(value('computer.safe')).toBe(0);
  });

  it('weak-battery: a battery that is warm before the shadow keeps more charge', async () => {
    const lowest = async (...commands: string[]) => {
      const { pass, send, simulation, value } = practise('weak-battery');
      for (const command of commands) expect(await send(command)).toMatch(/^yes/);
      pass(150);
      const from = simulation.now - 60 * MINUTE;
      const { values } = simulation.samples('petrel-1', 'power.charge', from, simulation.now);
      return { charge: Math.min(...values), forecast: value('power.forecast') };
    };
    const [helped, left] = [await lowest('payload.off', 'battery.preheat'), await lowest()];
    expect(helped.charge).toBeGreaterThan(60);
    expect(left.charge).toBeLessThan(helped.charge - 5);
    // The forecast an orbit ahead says what then happens.
    expect(Math.abs(helped.forecast - helped.charge)).toBeLessThan(5);
  });

  it('fast-wheels: only the coils can take the momentum out', async () => {
    const { send, until, value } = practise('fast-wheels');
    expect(value('attitude.fastest')).toBeGreaterThan(5000);
    expect(await send('wheels.slow')).toBe('no: The magnetic coils are off');
    await send('coils.on');
    expect(await send('wheels.slow')).toMatch(/^yes/);
    until(() => value('attitude.fastest') < 1500, 10);
    expect(value('attitude.momentum')).toBeLessThan(4);
  });

  it('debris: a burn hours ahead moves the satellite out of the way', async () => {
    const { send, systems, until, value } = practise('debris');
    const state = () => {
      const now = systems.manoeuvre.state();
      if (!now) throw new Error('nothing comes close');
      return now;
    };
    expect(value('orbit.miss')).toBeLessThan(1);
    expect(state().risk).toBeGreaterThan(1e-5);
    expect(await send('burn.start')).toBe('no: No burn is loaded');
    await send('burn.load');
    expect(await send('burn.start')).toBe('no: Not in the attitude for the burn');
    await send('attitude.burn');
    until(() => value('attitude.burn') < 0.1, 4);
    expect(await send('burn.start')).toBe('no: The catalyst beds are below 180 °C');
    await send('thrusters.heat');
    until(() => value('propulsion.bed') > 182, 15);
    expect(await send('burn.start')).toMatch(/^yes/);
    const planned = state().options.map((o) => o.along);
    until(() => value('propulsion.gained') > 0.119, 3);
    const { chosen, fuel, options, risk, stage } = state();
    expect(stage).toBe('done');
    expect(risk).toBeLessThan(1e-9);
    expect(fuel).toBeLessThan(14.8);
    expect(value('orbit.miss')).toBeCloseTo(Math.hypot(chosen?.along ?? 0, chosen?.radial ?? 0), 0);
    // What the other burns would have done stays on record.
    options.forEach((o, i) => {
      expect(o.along).toBeCloseTo(planned[i] ?? NaN, 0);
    });
    expect(new Set(options.map((o) => o.along)).size).toBe(4);
  });
});
