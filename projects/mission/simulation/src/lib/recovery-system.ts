import { RecoveryState, SatelliteEvent, SensorState, UnitCondition, UnitState } from '@mc/model';
import { accepted, Answer, approach, CraftSystem, Moment, refused } from './craft-system';
import { noise, Spacecraft } from './spacecraft';

interface Unit {
  readonly name: string;
  readonly needs: readonly string[];
  /** Seconds from its command until it works. */
  readonly start: number;
  /** Safe mode switches it off. */
  readonly spared?: boolean;
}

const UNITS: Readonly<Record<string, Unit>> = {
  array: { name: 'Solar array', needs: [], start: 0 },
  battery: { name: 'Battery', needs: [], start: 0 },
  regulator: { name: 'Regulator', needs: ['array', 'battery'], start: 0 },
  computerA: { name: 'Computer A', needs: ['regulator'], start: 0 },
  computerB: { name: 'Computer B', needs: ['regulator'], start: 0 },
  heaters: { name: 'Heaters', needs: ['regulator'], start: 6, spared: true },
  memory: { name: 'Memory', needs: ['computerA'], start: 0 },
  data: { name: 'Data bus', needs: ['computerA'], start: 0 },
  receiver: { name: 'Receiver', needs: ['memory'], start: 0 },
  transmitter: { name: 'Transmitter', needs: ['data'], start: 0 },
  gyros: { name: 'Gyros', needs: ['data'], start: 0 },
  sun: { name: 'Sun sensors', needs: ['data'], start: 0 },
  coils: { name: 'Coils', needs: ['sun'], start: 0 },
  wheels: { name: 'Wheels', needs: ['gyros', 'coils'], start: 60, spared: true },
  tracker: { name: 'Star tracker', needs: ['wheels'], start: 40, spared: true },
  recorder: { name: 'Recorder', needs: ['transmitter'], start: 20, spared: true },
  xband: { name: 'X-band', needs: ['recorder', 'transmitter'], start: 30, spared: true },
  imaging: { name: 'Image unit', needs: ['coils'], start: 30, spared: true },
  camera: { name: 'Camera', needs: ['tracker', 'imaging'], start: 45, spared: true },
};
/** The commands that start units. */
const STARTS: Readonly<Record<string, readonly string[]>> = {
  'heaters.auto': ['heaters'],
  'wheels.on': ['wheels'],
  'tracker.on': ['tracker'],
  'xband.on': ['recorder', 'xband'],
  'camera.on': ['imaging', 'camera'],
};
/** From this pointing error on, for so many seconds, the satellite protects itself. */
const PROTECTION = { error: 5, seconds: 60 };
/** The sensors it measures the Sun with disagree by this many degrees. */
const DISAGREEMENT = 11.2;
/** With the coils alone it turns to the Sun in some minutes. */
const TURNING = 110;
const SUN_CURRENT = 9;

/**
 * The computer and the units it looks after. A broken sun sensor turns the satellite away until it
 * protects itself; from there the units come back one after another, each once what it needs works.
 */
export class RecoverySystem implements CraftSystem {
  /** When each unit works. What is not in here is off. */
  private readonly ready = new Map<string, number>(Object.keys(UNITS).map((id) => [id, 0]));
  private brokenAt: number | null = null;
  private safeSince: number | null = null;
  private error = 0;
  private sunAngle = 0;
  private beyond = 0;
  private excluded = false;
  private pointing = false;
  private read = false;
  private events: SatelliteEvent[] = [];
  private trace: RecoveryState['fault'][number][] = [];
  private time = 0;
  private count = 0;
  private fixed = 0;
  private restartedToday = 0;

  constructor(
    private readonly craft: Spacecraft,
    private readonly seed: number,
  ) {}

  /** A sun sensor fails: the satellite starts to follow a Sun that is not there. */
  break(time: number): void {
    this.brokenAt = time;
    this.excluded = false;
    this.pointing = false;
    this.read = false;
    this.beyond = 0;
    this.trace = Array.from({ length: 30 }, (_, i) => ({
      time: (i - 30) * 2,
      error: 0.03 + Math.abs(noise(this.seed + 71, i)) * 0.02,
      current: SUN_CURRENT + noise(this.seed + 72, i) * 0.06,
    }));
    this.events = [{ time, kind: 'event', text: 'Sun sensor 2: current step −82 %' }];
  }

  step(seconds: number, { sunlit, time }: Moment): void {
    this.time = time;
    this.count++;
    if (noise(this.seed + 73, this.count) > 0.985) this.fixed++;
    if (this.brokenAt === null) return;
    const since = (time - this.brokenAt) / 1000;
    if (this.safeSince === null) {
      this.error = 9.2 * (1 - Math.exp(-since / 70));
      this.sunAngle = this.error * 1.1;
      if (this.error > PROTECTION.error) this.beyond += seconds;
      this.note(time, since);
      if (this.beyond >= PROTECTION.seconds) this.protect(time);
    } else if (this.pointing) {
      this.sunAngle = approach(this.sunAngle, 0.35, seconds, TURNING);
      this.error = this.works('tracker')
        ? 0
        : this.works('wheels')
          ? approach(this.error, 0.12, seconds, 30)
          : Math.max(0.15, this.sunAngle);
    } else {
      // Held by the coils alone and with a sensor that is wrong, it sways.
      this.sunAngle = 31 + 9 * Math.sin(since / 170);
      this.error = this.sunAngle;
    }
    this.craft.sunFactor = Math.cos((this.sunAngle * Math.PI) / 180);
    this.craft.lostPointing = this.error;
    if (since <= 270) {
      this.trace.push({
        time: since,
        error: this.error,
        current: sunlit ? SUN_CURRENT * 0.18 + noise(this.seed + 74, this.count) * 0.05 : 0,
      });
    }
  }

  execute(commandId: string, time: number): Answer | null {
    const units = STARTS[commandId];
    if (units) return this.start(units, time);
    switch (commandId) {
      case 'events.read':
        this.read = true;
        return accepted(`${String(this.events.length + 206)} entries read`);
      case 'sensor.exclude':
        this.excluded = true;
        return accepted('Sun sensor 2 is no longer used');
      case 'attitude.sun':
        if (this.brokenAt !== null && !this.excluded) {
          return refused(`The sun sensors disagree by ${String(DISAGREEMENT)}°`);
        }
        this.pointing = true;
        return accepted('Turning to the Sun with the coils');
      case 'safe.exit': {
        // Without this fault, safe mode is a matter of the battery alone.
        if (this.safeSince === null) return null;
        const missing = ['heaters', 'wheels', 'tracker'].find((id) => !this.works(id));
        if (missing) return refused(`${UNITS[missing]?.name ?? missing} must work first`);
        this.craft.held = false;
        this.safeSince = null;
        this.brokenAt = null;
        this.craft.lostPointing = 0;
        this.craft.sunFactor = 1;
        this.sunAngle = 0;
        return null;
      }
      default:
        return null;
    }
  }

  values(): Readonly<Record<string, number>> {
    return {
      'attitude.sun': this.sunAngle,
      'computer.units': Object.keys(UNITS).filter((id) => this.condition(id) === 'working').length,
    };
  }

  /** What became of the sensors, by name. */
  sensors(): Partial<Record<string, SensorState['state']>> {
    if (!this.excluded && this.safeSince === null) return {};
    const tracker = this.works('tracker') ? {} : { 'Star tracker A': 'off' as const };
    return { ...tracker, ...(this.excluded ? { 'Sun sensor 2': 'excluded' as const } : {}) };
  }

  state(): RecoveryState {
    const works = (id: string) => this.works(id);
    const setting = (name: string, wanted: string, actual: string) => ({ name, wanted, actual });
    return {
      units: Object.entries(UNITS).map(([id, unit]): UnitState => {
        const condition = this.condition(id);
        return { id, name: unit.name, needs: unit.needs, condition, detail: this.detail(id) };
      }),
      events: this.read ? this.events : [],
      settings: [
        setting('attitude.sensor.sun', this.excluded ? '1' : '1, 2', this.excluded ? '1' : '1, 2'),
        setting('attitude.wheels', 'on', works('wheels') ? 'on' : 'off'),
        setting('attitude.tracker', 'A', works('tracker') ? 'A' : 'none'),
        setting('thermal.heater.mode', 'auto', works('heaters') ? 'auto' : 'manual'),
        setting('radio.xband', 'ready', works('xband') ? 'ready' : 'off'),
        setting('payload.mode', 'on', this.craft.payloadAllowed ? 'on' : 'off'),
        setting('computer.image', 'A 4.2.1', 'A 4.2.1'),
      ],
      safeSince: this.safeSince,
      restarts: Array.from({ length: 90 }, (_, i) =>
        i === 89 ? this.restartedToday : i === 90 - 21 * this.seed ? 1 : 0,
      ),
      fault: this.trace,
      memoryUsed: 41 + noise(this.seed + 75, Math.floor(this.count / 30)) * 1.5,
      errorsFixed: this.fixed,
    };
  }

  private note(time: number, since: number): void {
    const add = (at: number, kind: SatelliteEvent['kind'], text: string) => {
      if (since >= at && since < at + 2) this.events.push({ time, kind, text });
    };
    add(2, 'event', `The sun sensors differ by ${String(DISAGREEMENT)}°`);
    add(38, 'event', 'The filter follows the wrong sensor');
    if (this.beyond > 0 && this.beyond <= 2) {
      this.events.push({
        time,
        kind: 'alarm',
        text: `Pointing error above ${String(PROTECTION.error)}°`,
      });
    }
  }

  private protect(time: number): void {
    this.safeSince = time;
    this.restartedToday++;
    this.craft.held = true;
    this.craft.payloadAllowed = false;
    for (const [id, unit] of Object.entries(UNITS)) if (unit.spared) this.ready.delete(id);
    this.events.push(
      { time, kind: 'alarm', text: 'Protection level 3: safe mode' },
      { time: time + 1000, kind: 'event', text: 'Payload, X-band and wheels off' },
      { time: time + 8000, kind: 'event', text: 'Computer A restarted, cause 0x31' },
    );
  }

  private start(ids: readonly string[], time: number): Answer {
    let at = time;
    for (const id of ids) {
      const unit = UNITS[id];
      if (!unit || this.ready.has(id)) continue;
      const missing = unit.needs.find((n) => !this.works(n) && !ids.includes(n));
      if (missing) return refused(`${unit.name} needs ${UNITS[missing]?.name ?? missing}`);
      if (id === 'wheels' && this.sunAngle > 1) {
        return refused(`The Sun is still ${this.sunAngle.toFixed(0)}° away`);
      }
      at += unit.start * 1000;
      this.ready.set(id, at);
    }
    const names = ids.map((id) => UNITS[id]?.name ?? id).join(', ');
    return accepted(`${names}: ready in ${String(Math.round((at - time) / 1000))} s`);
  }

  private works(id: string): boolean {
    return this.condition(id) === 'working';
  }

  private condition(id: string): UnitCondition {
    if (id === 'computerB') return 'standby';
    const ready = this.ready.get(id);
    if (ready === undefined) return 'off';
    if (ready > this.time) return 'starting';
    // Safe mode keeps them on, but they have not yet done their work.
    const turning = this.safeSince !== null && this.sunAngle > 1;
    return turning && (id === 'sun' || id === 'coils') ? 'starting' : 'working';
  }

  private detail(id: string): string {
    const condition = this.condition(id);
    if (condition === 'off') return 'Off';
    const { craft } = this;
    switch (id) {
      case 'array':
        return `${craft.arrayNow.toFixed(0)} W`;
      case 'battery':
        return `${craft.charge.toFixed(0)} %`;
      case 'regulator':
        return `${craft.voltage.toFixed(1)} V`;
      case 'computerA':
        return this.restartedToday > 0 ? 'Restarted' : 'In charge';
      case 'sun':
        return condition === 'starting'
          ? this.excluded
            ? 'Sensor 1 only'
            : 'Disagree'
          : `${this.sunAngle.toFixed(1)}° off`;
      case 'coils':
        return condition === 'starting' ? (this.pointing ? 'Turning' : 'Damping') : 'Ready';
      default:
        return { working: 'Ready', starting: 'Starting', standby: 'Standby' }[condition];
    }
  }
}
