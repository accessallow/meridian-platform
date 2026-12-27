import { CommandReply } from '@mc/model';
import { FleetSimulation, STEP_MS } from './fleet-simulation';
import { MISSION_START } from './simulation-clock';
import { COMMANDS, Spacecraft } from './spacecraft';

const MINUTE = 60_000;
const at = (minutes: number) => MISSION_START + minutes * MINUTE;

/** Sends a command and takes the step in which it is carried out. */
function send(simulation: FleetSimulation, commandId: string): Promise<CommandReply> {
  const reply = simulation.send('kestrel-1', commandId);
  simulation.advanceTo(simulation.now + STEP_MS);
  return reply;
}

describe('commands to the simulated fleet', () => {
  it('reach a satellite only while a station is in contact', async () => {
    const simulation = new FleetSimulation();
    simulation.advanceTo(at(20));
    expect(simulation.contact('kestrel-1')).toBeNull();
    await expect(send(simulation, 'system.ping')).rejects.toThrow(
      'Kestrel 1 is not in contact with any station.',
    );
    simulation.advanceTo(at(30));
    expect(simulation.contact('kestrel-1')?.name).toBe('Sierra Alta');
    expect(await send(simulation, 'system.ping')).toMatchObject({
      accepted: true,
      at: at(30) + STEP_MS,
      station: { name: 'Sierra Alta' },
    });
    expect(simulation.contact('nobody')).toBeNull();
  });

  it('repair the battery of Kestrel 1 in its next contact', async () => {
    const simulation = new FleetSimulation();
    simulation.advanceTo(at(29));
    expect(simulation.latest('kestrel-1', 'thermal.heater')).toBe(1);
    expect((await send(simulation, 'heater.reset')).detail).toContain('heater off');
    expect(simulation.latest('kestrel-1', 'thermal.heater')).toBe(0);
    simulation.advanceTo(at(75));
    const { times, values } = simulation.samples('kestrel-1', 'power.charge', at(29), at(75));
    const recovered = ((times[values.findIndex((v) => v > 66)] ?? NaN) - MISSION_START) / MINUTE;
    expect(recovered).toBeGreaterThan(35);
    expect(recovered).toBeLessThan(75);
    expect(Math.min(...values)).toBeGreaterThan(35);
  });
});

describe('the commands on offer', () => {
  it('are all known on board, and no other is', async () => {
    const simulation = new FleetSimulation();
    simulation.advanceTo(at(30));
    for (const { id } of COMMANDS) {
      expect((await send(simulation, id)).detail).not.toContain('Unknown command');
    }
    expect(await send(simulation, 'self.destruct')).toMatchObject({
      accepted: false,
      detail: 'Unknown command self.destruct',
    });
  });
});

describe('Spacecraft.execute', () => {
  const design = {
    batteryCapacity: 100,
    arrayPower: 400,
    basePower: 100,
    payloadPower: 100,
    heaterPower: 100,
    recordingRate: 1,
  };
  const sun = { sunlit: true, contact: null, latitude: 0 };
  const night = { sunlit: false, contact: null, latitude: 0 };

  it('switches the payload off and on', () => {
    const craft = new Spacecraft(design, 1);
    const recording = () => {
      craft.step(2, sun);
      return craft.values()['payload.recording'];
    };
    expect(recording()).toBe(1);
    craft.execute('payload.off');
    expect(recording()).toBe(0);
    craft.execute('payload.on');
    expect(recording()).toBe(1);
  });

  it('refuses to leave safe mode while the battery is low', () => {
    const craft = new Spacecraft(design, 1);
    while (craft.values()['computer.safe'] === 0) craft.step(10, night);
    const refused = craft.execute('safe.exit');
    expect(refused.accepted).toBe(false);
    expect(refused.detail).toMatch(/^Battery charge is only 3\d %$/);
  });
});
