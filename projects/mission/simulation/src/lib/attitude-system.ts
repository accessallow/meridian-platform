import { AttitudeState, SensorState } from '@mc/model';
import { accepted, Answer, CraftSystem, Moment, refused } from './craft-system';
import { noise, Spacecraft } from './spacecraft';

/** How the four wheels share the work of the first, and where the slowing plan takes them. */
const SHARES = [1, -0.48, 0.79, 0.62] as const;
const TARGETS = [1400, -700, 1200, 1000] as const;
/** Wheel speeds after a day of sunlight on one side. */
const LOADED = [5160, -2470, 4088, 3214] as const;
/** Newton metre seconds for each revolution per minute. */
const MOMENTUM = 0.00111;
/** How fast the coils can slow the fastest wheel, in rpm per second. */
const SLOWING = 8.4;
/** The slowing plan needs this long, in seconds: every wheel arrives at the same time. */
const DURATION = (LOADED[0] - TARGETS[0]) / SLOWING;
const COIL_LIMIT = 100;

/** The four wheels, the magnetic coils that slow them, and the sensors. */
export class AttitudeSystem implements CraftSystem {
  /** What each wheel turns faster than the attitude alone would need. */
  private extra: number[] = SHARES.map(() => 0);
  private started: number[] = SHARES.map(() => 0);
  private planned = false;
  private coilsOn = false;
  private slowing = false;
  private count = 0;
  private latitude = 0;
  private readonly heat = SHARES.map(() => 31);
  /** Set by the recovery: what the sensors are good for just now. */
  sensors: () => Partial<Record<string, SensorState['state']>> = () => ({});

  constructor(
    private readonly craft: Spacecraft,
    private readonly seed: number,
  ) {}

  /** Brings the wheels near their limit. */
  load(): void {
    this.extra = LOADED.map((speed, i) => speed - this.base(i));
    this.coilsOn = false;
    this.slowing = false;
    this.planned = false;
  }

  step(seconds: number, { latitude }: Moment): void {
    this.count++;
    this.latitude = latitude;
    if (this.slowing && this.coilsOn) {
      const moved = this.extra.map((extra, i) => {
        const [from, to] = [this.started[i] ?? 0, TARGETS[i] ?? 0];
        const speed = this.base(i) + extra;
        const part = ((from - to) / DURATION) * seconds;
        const arrived = Math.abs(speed - to) <= Math.abs(part);
        return { arrived, extra: arrived ? to - this.base(i) : extra - part };
      });
      this.extra = moved.map((wheel) => wheel.extra);
      this.slowing = !moved.every((wheel) => wheel.arrived);
    }
    this.heat.forEach((heat, i) => {
      const goal = 29 + Math.abs(this.speed(i)) * 0.0024;
      this.heat[i] = heat + (goal - heat) * (seconds / 600);
    });
  }

  execute(commandId: string): Answer | null {
    switch (commandId) {
      case 'coils.on':
        this.coilsOn = true;
        return accepted('Coils on, field model loaded');
      case 'coils.off':
        this.coilsOn = false;
        this.slowing = false;
        return accepted('Coils off');
      case 'wheels.slow':
        if (!this.coilsOn) return refused('The magnetic coils are off');
        this.started = SHARES.map((_, i) => this.speed(i));
        this.slowing = true;
        this.planned = true;
        return accepted(`Four wheels, ready in ${(DURATION / 60).toFixed(0)} min`);
      default:
        return null;
    }
  }

  values(): Readonly<Record<string, number>> {
    const speeds = SHARES.map((_, i) => this.speed(i));
    const fastest = Math.max(...speeds.map(Math.abs));
    const jitter = noise(this.seed + 41, this.count) * 12;
    return {
      // The first wheel is the one that everybody knows.
      'attitude.wheel': (speeds[0] ?? 0) + noise(this.seed * 31 + 8, this.craft.steps) * 12,
      'attitude.wheel2': (speeds[1] ?? 0) + jitter,
      'attitude.wheel3': (speeds[2] ?? 0) - jitter,
      'attitude.wheel4': (speeds[3] ?? 0) + jitter * 0.7,
      'attitude.fastest': fastest,
      'attitude.momentum': Math.hypot(...speeds) * MOMENTUM,
      'attitude.vibration': 0.9 + (fastest / 4600) ** 2 + Math.abs(jitter) * 0.01,
    };
  }

  state(): AttitudeState {
    const error = this.craft.pointingError;
    const direction = noise(this.seed + 43, this.count) * Math.PI;
    const wobble = (i: number) => noise(this.seed + 44 + i, this.count) * 0.0008;
    const [field, coils] = [this.field(), this.coils()];
    const known = this.sensors();
    const sensor = (name: string, age: number, weight: number, usual: SensorState['state']) => {
      const state = known[name] ?? usual;
      return { name, state, age, weight: state === 'used' ? weight : 0 };
    };
    return {
      axes: [
        {
          name: 'Roll',
          target: -0.4,
          angle: -0.4 + error * Math.cos(direction) * 0.7,
          rate: wobble(0),
        },
        { name: 'Pitch', target: 0.1, angle: 0.1 + error * Math.sin(direction), rate: wobble(1) },
        {
          name: 'Yaw',
          target: 0.3,
          angle: 0.3 + error * Math.cos(direction) * 0.7,
          rate: wobble(2),
        },
      ],
      wheels: SHARES.map((_, i) => {
        const speed = this.speed(i);
        const rate =
          this.slowing && this.coilsOn
            ? ((this.started[i] ?? 0) - (TARGETS[i] ?? 0)) / DURATION
            : noise(this.seed + 50 + i, this.count) * 0.6;
        return {
          speed,
          target: this.planned ? (TARGETS[i] ?? 0) : null,
          started: this.started[i] ?? 0,
          current: 0.09 + Math.abs(speed) * 0.000062,
          torque: -rate * 0.25,
          temperature: this.heat[i] ?? 0,
        };
      }),
      coilsOn: this.coilsOn,
      slowing: this.slowing,
      coils,
      field,
      sensors: [
        sensor('Star tracker A', 0.2, 0.62, 'used'),
        sensor('Star tracker B', 4, 0, this.craft.lit ? 'blinded' : 'spare'),
        sensor('Gyro 1', 0.1, 0.31, 'used'),
        sensor('Gyro 2', 0.1, 0, 'spare'),
        sensor('Magnetometer', 1, 0.05, 'used'),
        sensor('Sun sensor 1', 0.5, 0.01, this.craft.lit ? 'used' : 'spare'),
        sensor('Sun sensor 2', 0.5, 0.01, this.craft.lit ? 'used' : 'spare'),
      ],
      torques: [
        { name: 'Gravity', value: 12 + 9 * Math.abs(Math.sin((this.latitude * Math.PI) / 90)) },
        { name: 'Sunlight', value: this.craft.lit ? 24.9 : 0 },
        { name: 'Air', value: 6.2 },
        { name: 'Own magnetism', value: Math.hypot(...field) * 0.26 },
      ],
    };
  }

  /** What attitude alone asks of a wheel: the first follows the latitude, the others share. */
  private base(wheel: number): number {
    return this.craft.wheel * (SHARES[wheel] ?? 0);
  }

  private speed(wheel: number): number {
    return this.base(wheel) + (this.extra[wheel] ?? 0);
  }

  /** The Earth's field as a dipole, along the direction of flight, across it and down. */
  private field(): number[] {
    const latitude = (this.latitude * Math.PI) / 180;
    return [24 * Math.cos(latitude), 4 * Math.sin(latitude * 2), -48 * Math.sin(latitude)];
  }

  /** The moment that turns the field against the stored momentum. */
  private coils(): number[] {
    if (!this.coilsOn || !this.slowing) return [0, 0, 0];
    const [bx = 0, by = 0, bz = 0] = this.field();
    const [hx = 0, hy = 0, hz = 0] = this.extra;
    const cross = [by * hz - bz * hy, bz * hx - bx * hz, bx * hy - by * hx];
    return cross.map((m) => Math.max(-COIL_LIMIT, Math.min(COIL_LIMIT, m * 0.0009)));
  }
}
