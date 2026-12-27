import { FileState, RadioState, RecordedFile, RecorderState } from '@mc/model';
import { accepted, Answer, approach, CraftSystem, Moment, refused } from './craft-system';
import { noise, Spacecraft } from './spacecraft';

/** In gigahertz, and in megabits per second. */
const FREQUENCY = 8.2125;
const RATES = [240, 120, 60] as const;
/** What the decoder needs, and how much more there must be to choose a rate. */
const NEEDED = 4.5;
const SPARE = 1.5;
const BOLTZMANN = 228.6;
/** In megabytes. */
const CAPACITY = 26_000;
const FRAME = 0.00112;
const FIRST_ID = 412;
/** The files that arrive damaged the first time, by their place in the queue. */
const DAMAGED = [3, 17, 38];
const TARGETS = [
  'Bergen harbour',
  'Rhine delta',
  'Po valley',
  'Etna, east',
  'Nile delta',
  'Suez, north',
  'Aswan',
  'Lake Tana',
  'Rift valley',
  'Mombasa',
  'Zambezi mouth',
  'Durban',
  'Agulhas bank',
  'Gulf of Aden',
  'Karachi',
  'Indus delta',
  'Kutch, west',
  'Mumbai port',
  'Kerala coast',
  'Colombo',
] as const;

interface QueuedFile {
  readonly id: string;
  readonly target: string;
  readonly size: number;
  readonly priority: 1 | 2 | 3;
  readonly flawed: boolean;
  state: FileState;
  sent: number;
  tries: number;
}

/**
 * The recorder with its files, the antenna and the fast radio. Until it holds files, the satellite
 * sends what it records by itself, as the others do.
 */
export class DownlinkSystem implements CraftSystem {
  private files: QueuedFile[] = [];
  private pointed = false;
  private pointingError = 38;
  private sending = false;
  private all = false;
  private frames = 0;
  private lost = 0;
  private count = 0;
  private moment: Moment | null = null;

  constructor(
    private readonly craft: Spacecraft,
    private readonly prefix: string,
    private readonly seed: number,
  ) {}

  /** Fills the recorder: the last contacts were missed. */
  fill(): void {
    this.files = Array.from({ length: 60 }, (_, i) => {
      const priority = i % 7 === 0 || i % 5 === 3 ? 1 : i % 3 === 2 ? 3 : 2;
      return {
        id: `${this.prefix}-${String(FIRST_ID + i).padStart(4, '0')}`,
        target: `${TARGETS[i % TARGETS.length] ?? ''}${i < TARGETS.length ? '' : `, ${String(Math.floor(i / TARGETS.length) + 1)}`}`,
        size: Math.round(374 + noise(this.seed + 7, i) * 34),
        priority,
        flawed: DAMAGED.includes(i),
        state: 'waiting',
        sent: 0,
        tries: 0,
      };
    });
    this.craft.automaticDownlink = false;
    this.pointed = false;
    this.pointingError = 38;
    this.sending = false;
    this.all = false;
    this.settle();
  }

  step(seconds: number, moment: Moment): void {
    this.moment = moment;
    this.count++;
    this.pointingError = this.pointed
      ? approach(this.pointingError, 0.012, seconds, 4)
      : approach(this.pointingError, 38, seconds, 120);
    if (this.files.length === 0) return;
    let budget = this.sending ? (this.rate() / 8) * seconds : 0;
    this.frames += budget / FRAME;
    if (budget > 0 && noise(this.seed + 11, this.count) > 0.93) this.lost += 3;
    while (budget > 0) {
      const file = this.next();
      if (!file) break;
      file.state = 'sending';
      const part = Math.min(budget, file.size - file.sent);
      file.sent += part;
      budget -= part;
      if (file.sent >= file.size) {
        file.tries++;
        file.state = file.flawed && file.tries === 1 ? 'again' : 'good';
      }
    }
    this.settle();
  }

  execute(commandId: string): Answer | null {
    switch (commandId) {
      case 'antenna.point':
        this.pointed = true;
        return accepted('Antenna follows the station');
      case 'downlink.start':
        if (this.files.length === 0) return refused('No files are waiting');
        if (!this.pointed) return refused('The antenna does not point at the station');
        this.sending = true;
        return accepted(`Sending ${String(this.wanted().length)} files of priority 1 and 2`);
      case 'downlink.all':
        this.all = true;
        return accepted('Priority 3 is sent as well');
      case 'downlink.repeat': {
        const again = this.files.filter((f) => f.state === 'again');
        for (const file of again) {
          file.state = 'waiting';
          file.sent = 0;
        }
        return accepted(`${String(again.length)} damaged files are sent again`);
      }
      case 'downlink.stop':
        this.sending = false;
        for (const file of this.files) if (file.state === 'sending') file.state = 'waiting';
        return accepted('Transmitter off');
      case 'recorder.free': {
        const before = this.files.length;
        this.files = this.files.filter((f) => f.state !== 'good');
        this.settle();
        return accepted(`${String(before - this.files.length)} files deleted`);
      }
      default:
        return null;
    }
  }

  values(): Readonly<Record<string, number>> {
    const wanted = this.wanted();
    const total = wanted.reduce((sum, f) => sum + f.size, 0);
    const sent = wanted.reduce((sum, f) => sum + f.sent, 0);
    const range = this.moment?.range ?? null;
    return {
      'downlink.margin': range === null ? NaN : this.received(this.rate() || 60) - NEEDED,
      'downlink.rate': this.sending && this.next() ? this.rate() : 0,
      'downlink.sent': total === 0 ? 0 : (sent / total) * 100,
      'downlink.damaged': this.files.filter((f) => f.flawed && f.tries === 1).length,
    };
  }

  recorder(): RecorderState | null {
    if (this.files.length === 0) return null;
    return {
      files: this.files.map(({ id, target, size, priority, state, sent }): RecordedFile => {
        return { id, target, size, priority, state, sent: sent / size };
      }),
      capacity: CAPACITY,
      sending: this.sending,
      all: this.all,
      frames: Math.round(this.frames),
      framesLost: this.lost,
    };
  }

  radio(): RadioState {
    const range = this.moment?.range ?? null;
    const rate = range === null ? 0 : this.rate();
    return {
      pointed: this.pointed,
      pointingError: this.pointingError,
      range,
      rangeRate: this.moment?.rangeRate ?? 0,
      terms: range === null ? [] : this.terms(range, rate || 60),
      received: range === null ? NaN : this.received(rate || 60),
      needed: NEEDED,
      rate,
    };
  }

  /** The files that are to be sent, the most important first. */
  private wanted(): QueuedFile[] {
    return this.files
      .filter((f) => this.all || f.priority < 3)
      .sort((a, b) => a.priority - b.priority);
  }

  private next(): QueuedFile | undefined {
    const wanted = this.wanted();
    return wanted.find((f) => f.state === 'sending') ?? wanted.find((f) => f.state === 'waiting');
  }

  /** The fastest rate the link carries now, or 0. */
  private rate(): number {
    if (this.moment?.range == null || !this.pointed || this.pointingError > 0.5) return 0;
    return RATES.find((rate) => this.received(rate) >= NEEDED + SPARE) ?? 0;
  }

  private terms(range: number, rate: number): RadioState['terms'] {
    const elevation = Math.max(5, this.moment?.contact ?? 5);
    return [
      { name: 'Satellite EIRP', value: 9 },
      { name: 'Path loss', value: -(92.45 + 20 * Math.log10(FREQUENCY * range)) },
      { name: 'Atmosphere, rain', value: -0.35 / Math.sin((elevation * Math.PI) / 180) },
      { name: 'Pointing', value: -Math.min(30, 12 * (this.pointingError / 0.7) ** 2) },
      { name: 'Station G/T', value: 28.4 },
      { name: 'Boltzmann', value: BOLTZMANN },
      { name: 'Data rate', value: -10 * Math.log10(rate * 1e6) },
      { name: 'Receiver loss', value: -1.4 },
    ];
  }

  private received(rate: number): number {
    const range = this.moment?.range;
    if (range == null) return NaN;
    const sum = this.terms(range, rate).reduce((total, term) => total + term.value, 0);
    return sum + noise(this.seed + 13, this.count) * 0.25;
  }

  /** The recorder is as full as its files make it. */
  private settle(): void {
    this.craft.storage = (this.files.reduce((sum, f) => sum + f.size, 0) / CAPACITY) * 100;
  }
}
