import { CommandReply, Exercise, GroundStation, Satellite, TelemetrySamples } from '@mc/model';
import { lookAt, orbitOf } from '@mc/orbit';
import { CraftSystems } from './craft-systems';
import { EXERCISES } from './exercises';
import { SATELLITES, STATIONS } from './fleet-data';
import { SampleRing } from './sample-ring';
import { MISSION_START } from './simulation-clock';
import { Spacecraft, SpacecraftDesign, Surroundings } from './spacecraft';
import { TELEMETRY_POINTS } from './telemetry-points';

/** The simulation's fixed step, which is also the interval between samples. */
export const STEP_MS = 2000;
/** How long before the mission starts the simulation does, so that charts are not empty. */
const PROLOGUE_MS = 100 * 60_000;
/** Samples are kept for three hours. */
const KEPT = (3 * 3600_000) / STEP_MS;
/** Positions, sunlight and contacts are computed again after so many steps. */
const SURROUNDINGS_STEPS = 5;

const DESIGNS: Readonly<Record<string, SpacecraftDesign>> = {
  kestrel: {
    batteryCapacity: 480,
    arrayPower: 560,
    basePower: 150,
    payloadPower: 120,
    heaterPower: 450,
    recordingRate: 1.1,
  },
  heron: {
    batteryCapacity: 1500,
    arrayPower: 1500,
    basePower: 380,
    payloadPower: 420,
    heaterPower: 420,
    recordingRate: 0.35,
  },
  petrel: {
    batteryCapacity: 760,
    arrayPower: 760,
    basePower: 230,
    payloadPower: 140,
    heaterPower: 360,
    recordingRate: 0.8,
    shedding: [
      { loads: 'Second transmitter', saves: 12, below: 55 },
      { loads: 'Spare gyro and wheel 4', saves: 19, below: 50 },
      { loads: 'Heaters of the optics', saves: 25, below: 45 },
    ],
  },
};

/** Something that goes wrong at a given mission time. */
export interface Fault {
  readonly at: number;
  readonly satelliteId: string;
  readonly apply: (spacecraft: Spacecraft) => void;
}

/**
 * The fault of the mission: a minute into the shift, just before an eclipse, the thermostat of
 * Kestrel 1 fails with the battery heater on.
 */
export const HEATER_FAULT: Fault = {
  at: MISSION_START + 60_000,
  satelliteId: 'kestrel-1',
  apply: (spacecraft) => {
    spacecraft.heaterStuck = true;
  },
};

interface Craft {
  readonly satellite: Satellite;
  readonly spacecraft: Spacecraft;
  readonly systems: CraftSystems;
  readonly ring: SampleRing;
  surroundings: FleetSurroundings;
}

/** With the ground station that the satellite is in contact with. */
interface FleetSurroundings extends Surroundings {
  readonly station: GroundStation | null;
  readonly range: number | null;
  readonly rangeRate: number;
}

/** A command on its way: it takes effect at the next step. */
interface PendingCommand {
  readonly satelliteId: string;
  readonly commandId: string;
  readonly answer: (reply: CommandReply) => void;
  readonly fail: (error: Error) => void;
}

/**
 * The whole fleet, simulated in fixed steps of mission time. How often and how far it is moved on
 * makes no difference: the same faults always give the same samples.
 */
export class FleetSimulation {
  private readonly crafts: ReadonlyMap<string, Craft>;
  private time = MISSION_START - PROLOGUE_MS;
  private steps = 0;
  private pending: PendingCommand[] = [];
  private readonly exercises = new Set<string>();
  private readonly begun = new Set<string>();

  constructor(private readonly faults: readonly Fault[] = [HEATER_FAULT]) {
    const ids = TELEMETRY_POINTS.map((p) => p.id);
    this.crafts = new Map(
      SATELLITES.map((satellite, i) => {
        const spacecraft = new Spacecraft(designOf(satellite), i + 1);
        const craft: Craft = {
          satellite,
          spacecraft,
          systems: new CraftSystems(satellite, spacecraft, i + 1, MISSION_START),
          ring: new SampleRing(ids, KEPT, STEP_MS),
          surroundings: {
            sunlit: true,
            contact: null,
            latitude: 0,
            station: null,
            range: null,
            rangeRate: 0,
          },
        };
        return [satellite.id, craft];
      }),
    );
    this.advanceTo(MISSION_START);
  }

  /** Mission time of the newest samples. */
  get now(): number {
    return this.time;
  }

  /** Takes every step due by mission time `time`. Returns whether there was one. */
  advanceTo(time: number): boolean {
    const before = this.steps;
    while (this.time + STEP_MS <= time) this.step();
    return this.steps !== before;
  }

  latest(satelliteId: string, pointId: string): number {
    return this.crafts.get(satelliteId)?.ring.latest(pointId) ?? NaN;
  }

  samples(satelliteId: string, pointId: string, after: number, until: number): TelemetrySamples {
    const ring = this.crafts.get(satelliteId)?.ring;
    return (
      ring?.read(pointId, after, until) ?? {
        times: new Float64Array(),
        values: new Float32Array(),
      }
    );
  }

  /** The satellite in detail. */
  systems(satelliteId: string): CraftSystems | undefined {
    return this.crafts.get(satelliteId)?.systems;
  }

  /** Brings a situation about at the next step. Again if it has been before. */
  begin(exercise: Exercise): void {
    this.exercises.add(exercise.id);
  }

  hasBegun(exerciseId: string): boolean {
    return this.begun.has(exerciseId);
  }

  /** The ground station in contact with a satellite now. */
  contact(satelliteId: string): GroundStation | null {
    return this.crafts.get(satelliteId)?.surroundings.station ?? null;
  }

  /**
   * Sends a command, to be carried out at the next step, so that it takes a moment of mission
   * time and the same commands at the same time always have the same effect.
   */
  send(satelliteId: string, commandId: string): Promise<CommandReply> {
    return new Promise((answer, fail) => {
      this.pending.push({ satelliteId, commandId, answer, fail });
    });
  }

  private carryOut({ satelliteId, commandId, answer, fail }: PendingCommand): void {
    const craft = this.crafts.get(satelliteId);
    const station = craft?.surroundings.station;
    if (!craft || !station) {
      fail(
        new Error(`${craft?.satellite.name ?? satelliteId} is not in contact with any station.`),
      );
      return;
    }
    const reply =
      craft.systems.execute(commandId, this.time) ?? craft.spacecraft.execute(commandId);
    answer({ ...reply, at: this.time, station });
  }

  private step(): void {
    const from = this.time;
    this.time += STEP_MS;
    for (const fault of this.faults) {
      const craft = this.crafts.get(fault.satelliteId);
      if (craft && fault.at > from && fault.at <= this.time) fault.apply(craft.spacecraft);
    }
    for (const { id, satelliteId, apply } of EXERCISES) {
      const craft = this.crafts.get(satelliteId);
      if (!craft || !this.exercises.delete(id)) continue;
      apply(craft.systems, this.time);
      this.begun.add(id);
    }
    const commands = this.pending;
    this.pending = [];
    for (const command of commands) this.carryOut(command);
    for (const craft of this.crafts.values()) {
      if (this.steps % SURROUNDINGS_STEPS === 0) {
        craft.surroundings = surroundingsOf(craft.satellite, this.time, craft.surroundings);
      }
      craft.spacecraft.step(STEP_MS / 1000, craft.surroundings);
      craft.systems.step(STEP_MS / 1000, { ...craft.surroundings, time: this.time });
      craft.ring.push(this.time, { ...craft.spacecraft.values(), ...craft.systems.values() });
    }
    this.steps++;
  }
}

function designOf(satellite: Satellite): SpacecraftDesign {
  const design = DESIGNS[satellite.id.split('-')[0] ?? ''];
  if (!design) throw new Error(`There is no design for ${satellite.name}`);
  return design;
}

function surroundingsOf(
  satellite: Satellite,
  time: number,
  previous: FleetSurroundings,
): FleetSurroundings {
  const state = orbitOf(satellite).stateAt(time);
  if (!state) return previous;
  const best = STATIONS.map((station) => ({ station, ...lookAt(station, state) }))
    .filter((s) => s.elevation >= s.station.minElevation)
    .sort((a, b) => b.elevation - a.elevation)[0];
  const later = best ? orbitOf(satellite).stateAt(time + 1000) : null;
  return {
    sunlit: state.sunlit,
    latitude: state.latitude,
    contact: best?.elevation ?? null,
    station: best?.station ?? null,
    range: best?.range ?? null,
    rangeRate: best && later ? lookAt(best.station, later).range - best.range : 0,
  };
}
