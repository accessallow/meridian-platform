import { Command } from '@mc/model';

/** What the simulated satellites can be told to do. */
export const COMMANDS: readonly Command[] = [
  { id: 'system.ping', name: 'Ping', description: 'Asks for an answer and changes nothing.' },
  {
    id: 'heater.reset',
    name: 'Reset heater thermostat',
    description: 'Switches the battery heater off and restarts its thermostat.',
    critical: true,
  },
  { id: 'payload.off', name: 'Payload off', description: 'Stops the payload, to save power.' },
  { id: 'payload.on', name: 'Payload on', description: 'Lets the payload work again.' },
  {
    id: 'safe.exit',
    name: 'Leave safe mode',
    description: 'Goes back to normal work after the satellite protected itself.',
    critical: true,
  },
  { id: 'events.read', name: 'Read event memory', description: 'Sends what the computer noted.' },
  {
    id: 'sensor.exclude',
    name: 'Exclude sun sensor 2',
    description: 'The attitude control no longer listens to the second sun sensor.',
    critical: true,
  },
  { id: 'attitude.sun', name: 'Point at the Sun', description: 'Turns the array to the Sun.' },
  { id: 'heaters.auto', name: 'Heaters automatic', description: 'Lets the thermostats work.' },
  { id: 'wheels.on', name: 'Wheels on', description: 'Starts the reaction wheels.' },
  { id: 'tracker.on', name: 'Star tracker on', description: 'Starts the star tracker.' },
  { id: 'xband.on', name: 'X-band on', description: 'Starts the recorder and the fast radio.' },
  { id: 'camera.on', name: 'Camera on', description: 'Starts the image unit and the camera.' },
  { id: 'antenna.point', name: 'Point antenna', description: 'Follows the station in contact.' },
  { id: 'downlink.start', name: 'Start downlink', description: 'Sends priorities 1 and 2.' },
  { id: 'downlink.all', name: 'Send priority 3', description: 'Sends the rest of the files too.' },
  { id: 'downlink.repeat', name: 'Repeat files', description: 'Sends damaged files again.' },
  { id: 'downlink.stop', name: 'Stop downlink', description: 'Switches the transmitter off.' },
  {
    id: 'recorder.free',
    name: 'Free recorder',
    description: 'Deletes the files that have arrived undamaged.',
    critical: true,
  },
  { id: 'battery.preheat', name: 'Preheat battery', description: 'Warms it up for the shadow.' },
  { id: 'battery.normal', name: 'Normal battery heating', description: 'Ends the preheating.' },
  { id: 'coils.on', name: 'Coils on', description: 'Switches the magnetic coils on.' },
  { id: 'coils.off', name: 'Coils off', description: 'Switches the magnetic coils off.' },
  {
    id: 'wheels.slow',
    name: 'Slow wheels',
    description: 'Slows all four wheels against the magnetic field.',
    critical: true,
  },
  { id: 'thrusters.heat', name: 'Heat thrusters', description: 'Heats the catalyst beds.' },
  { id: 'thrusters.off', name: 'Thrusters off', description: 'Heaters off and valve closed.' },
  { id: 'attitude.burn', name: 'Turn for burn', description: 'Turns the thrusters backwards.' },
  { id: 'attitude.nominal', name: 'Turn back', description: 'Turns the payload to the Earth.' },
  { id: 'burn.load', name: 'Load burn', description: 'Loads the recommended burn.' },
  {
    id: 'burn.start',
    name: 'Arm and burn',
    description: 'Ignites a minute later. The burn ends by itself.',
    critical: true,
  },
];

/** What surrounds a satellite at one moment. */
export interface Surroundings {
  readonly sunlit: boolean;
  /** Its elevation above the horizon of the station it is in contact with, in degrees. */
  readonly contact: number | null;
  /** Its latitude, in degrees. */
  readonly latitude: number;
}

/** How a satellite is built: what makes one model differ from another. */
export interface SpacecraftDesign {
  /** In watt hours. */
  readonly batteryCapacity: number;
  /** What the solar array gives in full sunlight, in watts. */
  readonly arrayPower: number;
  /** What everything except the payload and the heater draws, in watts. */
  readonly basePower: number;
  readonly payloadPower: number;
  readonly heaterPower: number;
  /** Fills the storage, in per cent a minute while the payload works. */
  readonly recordingRate: number;
  /** What it switches off by itself as the charge falls, beside safe mode. */
  readonly shedding?: readonly Shed[];
}

/** Loads that are off below a charge, in per cent. They are part of the base power. */
export interface Shed {
  readonly loads: string;
  readonly saves: number;
  readonly below: number;
}

/** The heater switches on below, and off above, these battery temperatures. */
const THERMOSTAT = { on: 6, off: 12 };
/** Preheating keeps the battery at this temperature: from there it lasts through the shadow. */
export const PREHEATED = 20;
/** Below this charge the satellite switches its payload off to save itself. */
export const SAFE_MODE_CHARGE = 35;
/** From this charge on it leaves that mode by itself, or when told to. */
const RECOVERED_CHARGE = 50;
const TRANSMITTER_POWER = 45;

/** A repeatable value between -1 and 1 for a step, so that a run never depends on call order. */
export function noise(seed: number, step: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(step, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x7fffffff - 1;
}

/**
 * One simulated satellite: its power, heat, attitude, data and radio, coupled as in a real one.
 * Eclipse drains the battery and cools it, the cold switches the heater on, and the heater drains
 * the battery further. It moves in fixed steps, so the same steps always give the same values.
 */
export class Spacecraft {
  /** The thermostat has failed with the heater on. */
  heaterStuck = false;
  /** Sends what it records by itself, in every contact. */
  automaticDownlink = true;
  /** Per cent of the recorder in use. */
  storage = 30;
  /** What is left of the battery's capacity, 0 to 1. */
  batteryHealth = 1;
  batteryTemperature = 15;
  payloadTemperature = 18;
  /** What the Sun warms the battery to, in °C. */
  sunWarmth = 17;
  /** In sunlight the heater warms the battery up for the shadow. */
  preheating = false;
  payloadAllowed = true;
  /** Safe mode does not end by itself. */
  held = false;
  /** How squarely the Sun meets the array, 0 to 1. */
  sunFactor = 1;
  /** How far it points away from where it should, beyond the usual, in degrees. */
  lostPointing = 0;
  charge = 96;
  /** The speed that the attitude asks of the first wheel. */
  wheel = 0;
  readonly shedding: (Shed & { off: boolean })[];
  private heater = false;
  private safe = false;
  private array = 0;
  private load = 0;
  private flow = 0;
  private surroundings: Surroundings = { sunlit: true, contact: null, latitude: 0 };
  private count = 0;

  constructor(
    readonly design: SpacecraftDesign,
    private readonly seed: number,
  ) {
    this.shedding = (design.shedding ?? []).map((shed) => ({ ...shed, off: false }));
  }

  /** One that is in the same state and goes its own way from here. */
  copy(): Spacecraft {
    const copy = new Spacecraft(this.design, this.seed);
    Object.assign(copy, this, { shedding: this.shedding.map((shed) => ({ ...shed })) });
    return copy;
  }

  /** Moves on by `seconds`. */
  step(seconds: number, surroundings: Surroundings): void {
    const { design } = this;
    this.surroundings = surroundings;
    this.count++;
    const { sunlit, contact } = surroundings;
    if (this.charge < SAFE_MODE_CHARGE || this.held) this.safe = true;
    else if (this.charge > RECOVERED_CHARGE) this.safe = false;
    if (this.batteryTemperature < THERMOSTAT.on) this.heater = true;
    else if (this.batteryTemperature > THERMOSTAT.off) this.heater = false;
    if (this.preheating && sunlit) this.heater = this.batteryTemperature < PREHEATED;
    if (this.heaterStuck) this.heater = true;
    for (const shed of this.shedding) shed.off = this.charge < shed.below + (shed.off ? 5 : 0);

    const recording = this.recording;
    const { base, heater, payload, transmitter } = this.draws;
    this.load = base + heater + payload + transmitter;
    this.array +=
      ((sunlit ? design.arrayPower * this.sunFactor : 0) - this.array) * Math.min(1, seconds / 20);
    // The charger takes less and less as the battery fills up.
    const surplus = this.array - this.load;
    this.flow = surplus > 0 ? surplus * Math.min(1, (100.5 - this.charge) / 6) : surplus;
    const energy = (this.flow * seconds) / 3600;
    this.charge = clamp(
      this.charge + (energy / (design.batteryCapacity * this.batteryHealth)) * 100,
      0,
      100,
    );

    const surrounding = (sunlit ? this.sunWarmth : -8) + (this.heater ? 44 : 0);
    this.batteryTemperature += (surrounding - this.batteryTemperature) * (seconds / 2400);
    const instrument = (sunlit ? 14 : 2) + (recording ? 12 : 0);
    this.payloadTemperature += (instrument - this.payloadTemperature) * (seconds / 1500);
    const filling = recording ? design.recordingRate : 0;
    const emptying = contact === null ? 0 : 7;
    if (this.automaticDownlink) {
      this.storage = clamp(this.storage + ((filling - emptying) * seconds) / 60, 0, 100);
    }
    this.wheel += (surroundings.latitude * 38 - this.wheel) * (seconds / 300);
  }

  /** Carries a command out. Returns whether it did, and what the satellite says about it. */
  execute(commandId: string): { readonly accepted: boolean; readonly detail: string } {
    const done = (detail: string) => ({ accepted: true, detail });
    switch (commandId) {
      case 'system.ping':
        return done('All systems answer');
      case 'heater.reset':
        this.heaterStuck = false;
        this.heater = false;
        return done('Thermostat restarted, heater off');
      case 'payload.off':
        this.payloadAllowed = false;
        return done('Payload off');
      case 'payload.on':
        this.payloadAllowed = true;
        return done('Payload on');
      case 'safe.exit':
        if (!this.safe) return done('Not in safe mode');
        // On its own it would go back at the next step.
        if (this.charge < RECOVERED_CHARGE) {
          return { accepted: false, detail: `Battery charge is only ${this.charge.toFixed(0)} %` };
        }
        this.safe = false;
        return done('Safe mode left');
      default:
        return { accepted: false, detail: `Unknown command ${commandId}` };
    }
  }

  /** The present values, by telemetry point. `NaN` where there is nothing to measure. */
  values(): Readonly<Record<string, number>> {
    const jitter = (channel: number, size: number) =>
      noise(this.seed * 31 + channel, this.count) * size;
    const { contact } = this.surroundings;
    const voltage = this.voltage;
    return {
      'power.charge': this.charge,
      'power.voltage': voltage + jitter(1, 0.03),
      'power.current': this.flow / voltage + jitter(2, 0.06),
      'power.array': Math.max(0, this.array + jitter(3, 2) * (this.array > 5 ? 1 : 0)),
      'power.load': this.load + jitter(4, 2),
      'thermal.battery': this.batteryTemperature + jitter(5, 0.05),
      'thermal.payload': this.payloadTemperature + jitter(6, 0.05),
      'thermal.heater': this.heater ? 1 : 0,
      'attitude.error': this.pointingError,
      'attitude.wheel': this.wheel + jitter(8, 12),
      'payload.storage': this.storage,
      'payload.recording': this.recording ? 1 : 0,
      'comms.signal': contact === null ? NaN : 6 + contact * 0.19 + jitter(9, 0.4),
      'computer.load': 34 + (this.recording ? 21 : 0) + jitter(10, 3),
      'computer.safe': this.safe ? 1 : 0,
    };
  }

  /** Steps taken so far. */
  get steps(): number {
    return this.count;
  }
  get voltage(): number {
    return 25.2 + this.charge * 0.071 + this.flow * 0.0016;
  }
  /** Between where it points and where it should, in degrees. */
  get pointingError(): number {
    const usual = 0.018 + Math.abs(noise(this.seed * 31 + 7, this.count) * 0.012);
    return usual + (this.safe && !this.held ? 0.09 : 0) + this.lostPointing;
  }
  get isSafe(): boolean {
    return this.safe;
  }
  get lit(): boolean {
    return this.surroundings.sunlit;
  }
  /** What the solar array gives now, in watts, and as a part of all it can. */
  get arrayNow(): number {
    return this.array;
  }
  get arrayShare(): number {
    return this.array / this.design.arrayPower;
  }
  /** What draws power now, in watts. */
  get draws(): Readonly<Record<'base' | 'heater' | 'payload' | 'transmitter', number>> {
    const { design } = this;
    const saved = this.shedding.reduce((sum, { off, saves }) => sum + (off ? saves : 0), 0);
    return {
      base: design.basePower - saved,
      heater: this.heater ? design.heaterPower : 0,
      payload: this.recording ? design.payloadPower : 0,
      transmitter: this.surroundings.contact === null ? 0 : TRANSMITTER_POWER,
    };
  }

  private get recording(): boolean {
    const { sunlit, latitude } = this.surroundings;
    return (
      this.payloadAllowed && !this.safe && sunlit && Math.abs(latitude) < 62 && this.storage < 90
    );
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
