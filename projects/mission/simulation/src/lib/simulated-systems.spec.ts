import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions } from '@meridian/actions';
import { coreModule, DefaultLookup, defineModule, service } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { optionsModule } from '@meridian/options';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import {
  CommandLink,
  Exercises,
  MissionClock,
  missionModelModule,
  SatelliteSystems,
  TelemetrySource,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { MISSION_START } from './simulation-clock';
import { simulationModule } from './simulation-module';

vi.setConfig({ testTimeout: 30_000 });

/** The simulation as other modules see it: by its capabilities, at the time the test sets. */
async function boot() {
  const time = signal(MISSION_START);
  const clock = { time, now: () => time() } as unknown as MissionClock;
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      windowsModule,
      dialogsModule,
      optionsModule,
      missionModelModule,
      orbitModule,
      defineModule({
        id: 'test.clock',
        displayName: 'Clock',
        version: '1.0.0',
        services: [
          service({ id: 'test.clock', token: MissionClock, useValue: clock, position: 1 }),
        ],
      }),
      simulationModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const lookup = TestBed.inject(DefaultLookup);
  const [systems, exercises, link, telemetry] = [
    lookup.lookup(SatelliteSystems),
    lookup.lookup(Exercises),
    lookup.lookup(CommandLink),
    lookup.lookup(TelemetrySource),
  ];
  if (!systems || !exercises || !link || !telemetry) throw new Error('no simulation');
  const pass = (minutes: number) => {
    time.update((t) => t + minutes * 60_000);
    TestBed.tick();
  };
  const send = async (satelliteId: string, commandId: string) => {
    for (let i = 0; i < 600 && !link.contact(satelliteId); i++) pass(1);
    const reply = link.send(satelliteId, commandId);
    pass(0.1);
    return (await reply).accepted;
  };
  pass(0.1);
  return { exercises, pass, send, systems, telemetry };
}

function known<T>(value: T | null): T {
  if (value === null) throw new Error('nothing known');
  return value;
}

describe('the systems of the satellites', () => {
  it('are unknown for a satellite that is not in the fleet', async () => {
    const { systems } = await boot();
    expect([
      systems.recorder('nobody'),
      systems.radio('nobody'),
      systems.power('nobody'),
      systems.attitude('nobody'),
      systems.recovery('nobody'),
      systems.manoeuvre('nobody'),
    ]).toEqual(Array(6).fill(null));
  });

  it('change with an exercise, once it is started', async () => {
    const { exercises, pass, systems } = await boot();
    expect(exercises.started('debris')).toBe(false);
    expect(systems.manoeuvre('heron-2')).toBeNull();
    exercises.start('nothing of that name');
    exercises.start('debris');
    pass(0.1);
    expect(exercises.started('debris')).toBe(true);
    expect(systems.manoeuvre('heron-2')?.object).toBe('DB-4711');
    expect(exercises.started('safe-mode')).toBe(false);
  });

  it('power: the parts agree with the telemetry', async () => {
    const { pass, send, systems, telemetry } = await boot();
    const power = () => known(systems.power('petrel-1'));
    const { array, cells, forecast, loads } = power();
    expect(cells.map((string) => string.length)).toEqual([8, 8, 8]);
    const [string = []] = cells;
    const volts = string.reduce((sum, cell) => sum + cell.voltage, 0);
    expect(Math.abs(volts - telemetry.value('petrel-1', 'power.voltage'))).toBeLessThan(0.5);
    const watts = loads.reduce((sum, load) => sum + load.power, 0);
    expect(Math.abs(watts - telemetry.value('petrel-1', 'power.load'))).toBeLessThan(15);
    expect(array).toHaveLength(48);
    expect(Math.min(...forecast.map((f) => f.charge))).toBeCloseTo(
      telemetry.value('petrel-1', 'power.forecast'),
    );

    const payload = () => power().shedding.find((s) => s.level === 1)?.off;
    expect([payload(), power().preheating]).toEqual([false, false]);
    expect(await send('petrel-1', 'payload.off')).toBe(true);
    expect(await send('petrel-1', 'battery.preheat')).toBe(true);
    expect([payload(), power().preheating]).toEqual([true, true]);
    expect(await send('petrel-1', 'battery.normal')).toBe(true);
    expect(power().preheating).toBe(false);
    // One shadow in every revolution, each with its lowest charge.
    const before = power().history.length;
    pass(200);
    expect(power().history.length).toBeGreaterThan(before);
  });

  it('attitude: a plan for each wheel, and coils that work only on it', async () => {
    const { exercises, pass, send, systems } = await boot();
    const attitude = () => known(systems.attitude('kestrel-2'));
    exercises.start('fast-wheels');
    pass(0.1);
    expect(attitude().wheels.map((w) => w.target)).toEqual([null, null, null, null]);
    expect(attitude().coils).toEqual([0, 0, 0]);
    await send('kestrel-2', 'coils.on');
    await send('kestrel-2', 'wheels.slow');
    expect(attitude().slowing).toBe(true);
    expect(attitude().coils.some((moment) => moment !== 0)).toBe(true);
    pass(10);
    const { coils, slowing, wheels } = attitude();
    expect([slowing, coils]).toEqual([false, [0, 0, 0]]);
    for (const { speed, started, target } of wheels) {
      expect(target).not.toBeNull();
      // They go on following the orbit, but stay below what the procedure asks for.
      expect(Math.abs(speed)).toBeLessThan(1500);
      expect(Math.abs(speed)).toBeLessThan(Math.abs(started));
    }
    await send('kestrel-2', 'coils.off');
    expect(attitude().coilsOn).toBe(false);
    expect(attitude().axes.map((a) => a.name)).toEqual(['Roll', 'Pitch', 'Yaw']);
  });

  it('recovery: a sensor that is left out counts for nothing', async () => {
    const { exercises, pass, send, systems } = await boot();
    exercises.start('safe-mode');
    pass(3);
    const sensor = (name: string) =>
      systems.attitude('kestrel-3')?.sensors.find((s) => s.name === name);
    expect(systems.recovery('kestrel-3')?.safeSince).toBeGreaterThan(MISSION_START);
    expect(sensor('Star tracker A')).toMatchObject({ state: 'off', weight: 0 });
    await send('kestrel-3', 'sensor.exclude');
    expect(sensor('Sun sensor 2')).toMatchObject({ state: 'excluded', weight: 0 });
  });

  it('downlink: the terms of the link budget add up to what is received', async () => {
    const { exercises, pass, send, systems } = await boot();
    exercises.start('full-recorder');
    pass(0.1);
    expect(systems.recorder('heron-1')?.files).toHaveLength(60);
    await send('heron-1', 'antenna.point');
    pass(1);
    const { needed, pointed, range, received, terms } = known(systems.radio('heron-1'));
    expect(pointed).toBe(true);
    expect(range).toBeGreaterThan(500);
    const sum = terms.reduce((all, term) => all + term.value, 0);
    expect(sum).toBeCloseTo(received, 0);
    expect(needed).toBeGreaterThan(0);
  });
});
