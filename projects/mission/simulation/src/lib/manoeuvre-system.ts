import { BurnOption, BurnStage, ManoeuvreState } from '@mc/model';
import { driftAfterBurn } from '@mc/orbit';
import { accepted, Answer, approach, CraftSystem, Moment, refused } from './craft-system';
import { noise } from './spacecraft';

/** Newtons, metres per second and metres per second squared. */
const THRUST = 12;
const EXHAUST = 220 * 9.81;
/** The catalyst beds of the thrusters start at this temperature, in °C. */
export const BED_READY = 180;
const BED_WARM = 212;
/** From the command until ignition, in milliseconds. */
const COUNTDOWN = 60_000;
/** Degrees to the attitude for the burn, and degrees a second. */
const TURN = 87.1;
const TURN_RATE = 0.68;
/** What is known about both orbits, in kilometres. */
const SPREAD = { along: 1.4, radial: 0.45 };
/** Both bodies together, in kilometres. */
const SIZE = 0.02;
const MISS = { along: -0.6, radial: 0.5 };
/** From the exercise's start to the closest approach. */
const NOTICE = 9 * 3600_000;
const CHOICES = [
  { id: 'A', speed: 0.08, next: 31 },
  { id: 'B', speed: 0.12, next: 44 },
  { id: 'C', speed: 0.16, next: 3 },
  { id: 'D', speed: -0.12, next: 18 },
] as const;
const RECOMMENDED = 'B';

/** The probability of a collision for a small body: the density at the miss times its area. */
export function collisionRisk(along: number, radial: number): number {
  const density =
    Math.exp(-0.5 * ((along / SPREAD.along) ** 2 + (radial / SPREAD.radial) ** 2)) /
    (2 * Math.PI * SPREAD.along * SPREAD.radial);
  return density * Math.PI * SIZE ** 2;
}

/** A piece of debris that comes close, and the thrusters that get out of its way. */
export class ManoeuvreSystem implements CraftSystem {
  private approach: number | null = null;
  private miss = MISS;
  private gained = 0;
  /** The burn in the computer. */
  private loaded: string | null = null;
  private stage: BurnStage = 'none';
  private ignition: number | null = null;
  /** What the burns would have come to when one was made. */
  private decided: readonly BurnOption[] | null = null;
  private heating = false;
  private turning: 'burn' | 'home' = 'home';
  private angle = TURN;
  private readonly thrusters = [18, 19, 18, 19];
  private fuel = 14.8;
  private pressure = 21.4;
  private time = 0;
  private count = 0;

  constructor(
    private readonly mass: number,
    /** Radians a second. */
    private readonly motion: number,
    private readonly seed: number,
  ) {}

  /** The screening finds an object that will come too close. */
  threaten(time: number): void {
    this.approach = time + NOTICE;
    this.miss = MISS;
    this.gained = 0;
    this.loaded = null;
    this.stage = 'none';
    this.ignition = null;
    this.decided = null;
  }

  step(seconds: number, { time }: Moment): void {
    this.time = time;
    this.count++;
    [0, 1].forEach((i) => {
      const from = this.thrusters[i] ?? 0;
      this.thrusters[i] = approach(from, this.heating ? BED_WARM : 18, seconds, i ? 225 : 240);
    });
    const goal = this.turning === 'burn' ? 0.02 : TURN;
    const way = TURN_RATE * seconds;
    this.angle =
      Math.abs(this.angle - goal) <= way ? goal : this.angle + Math.sign(goal - this.angle) * way;
    if (this.stage === 'armed' && this.ignition !== null && time >= this.ignition) {
      this.decided = this.options();
      this.stage = 'burning';
    }
    if (this.stage === 'burning') this.burn(seconds);
  }

  execute(commandId: string, time: number): Answer | null {
    switch (commandId) {
      case 'thrusters.heat':
        this.heating = true;
        return accepted('Catalyst beds 1 and 2 are heated');
      case 'thrusters.off':
        this.heating = false;
        if (this.stage !== 'done') this.stage = 'none';
        return accepted('Thrusters off, valve closed');
      case 'attitude.burn':
        this.turning = 'burn';
        return accepted(`Turning ${String(TURN)}°, ${String(Math.round(TURN / TURN_RATE))} s`);
      case 'attitude.nominal':
        this.turning = 'home';
        return accepted('Turning back');
      case 'burn.load': {
        const option = this.options().find((o) => o.id === RECOMMENDED);
        if (!option) return refused('Nothing comes close: there is no burn to load');
        this.loaded = option.id;
        this.stage = 'loaded';
        return accepted(`Burn ${option.id}, ${option.speed.toFixed(3)} m/s, checksum 7F3A`);
      }
      case 'burn.start':
        if (this.stage !== 'loaded') return refused('No burn is loaded');
        if (this.angle > 0.1) return refused('Not in the attitude for the burn');
        if (Math.min(...this.thrusters.slice(0, 2)) < BED_READY) {
          return refused(`The catalyst beds are below ${String(BED_READY)} °C`);
        }
        this.stage = 'armed';
        this.ignition = time + COUNTDOWN;
        return accepted('Armed, ignition in 60 s');
      default:
        return null;
    }
  }

  values(): Readonly<Record<string, number>> {
    return {
      'propulsion.bed':
        Math.min(...this.thrusters.slice(0, 2)) + noise(this.seed + 81, this.count) * 0.3,
      'propulsion.pressure': this.pressure + noise(this.seed + 82, this.count) * 0.03,
      'propulsion.gained': this.gained,
      'attitude.burn': this.angle,
      'orbit.miss': this.approach === null ? NaN : Math.hypot(this.miss.along, this.miss.radial),
    };
  }

  state(): ManoeuvreState | null {
    if (this.approach === null) return null;
    const options = this.options();
    const chosen = CHOICES.find((c) => c.id === this.loaded);
    return {
      object: 'DB-4711',
      approach: this.approach,
      options,
      chosen: options.find((o) => o.id === this.loaded) ?? null,
      ...this.miss,
      risk: collisionRisk(this.miss.along, this.miss.radial),
      spread: SPREAD,
      stage: this.stage,
      ignition: this.ignition,
      duration: this.duration(chosen?.speed ?? CHOICES[1].speed),
      gained: this.gained,
      thrusters: [...this.thrusters],
      heating: this.heating,
      turned: this.angle < 0.1,
      fuel: this.fuel,
      pressure: this.pressure,
    };
  }

  private burn(seconds: number): void {
    const wanted = CHOICES.find((c) => c.id === this.loaded)?.speed ?? 0;
    const part = Math.min((THRUST / this.mass) * seconds, Math.abs(wanted) - this.gained);
    this.gained += part;
    this.fuel -= (part * this.mass) / EXHAUST;
    this.pressure -= part * 0.4;
    const left = ((this.approach ?? this.time) - this.time) / 1000;
    const moved = driftAfterBurn(part * Math.sign(wanted), this.motion, Math.max(0, left));
    this.miss = {
      along: this.miss.along + moved.along,
      radial: this.miss.radial + moved.radial,
    };
    if (this.gained >= Math.abs(wanted) - 1e-6) this.stage = 'done';
  }

  /** What each burn would come to if it were made now, or when one was made. */
  private options(): readonly BurnOption[] {
    if (this.approach === null) return [];
    if (this.decided) return this.decided;
    const left = Math.max(0, (this.approach - this.time) / 1000);
    return CHOICES.map(({ id, speed, next }) => {
      const moved = driftAfterBurn(speed, this.motion, left);
      const along = this.miss.along + moved.along;
      const radial = this.miss.radial + moved.radial;
      return {
        id,
        speed,
        along,
        radial,
        fuel: (Math.abs(speed) * this.mass) / EXHAUST,
        risk: collisionRisk(along, radial),
        next,
        recommended: id === RECOMMENDED,
      };
    });
  }

  private duration(speed: number): number {
    return (Math.abs(speed) * this.mass) / THRUST;
  }
}
