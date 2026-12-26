import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, GlobalContext, lookupSignal, ModuleManager } from '@meridian/core';
import { WindowManager } from '@meridian/windows';
import {
  Alarm,
  AlarmLog,
  ClockRate,
  Fleet,
  MissionClock,
  PassPlan,
  Procedures,
  TelemetrySource,
} from '@mc/model';
import { PROCEDURES_FOLDER } from '@mc/procedures';

/** The id of the Guide view. */
export const GUIDE_VIEW = 'mc.guide';

/** The steps of the story, in order. `ready` is before it starts and `done` after it. */
export const STAGES = [
  'ready',
  'watch',
  'notice',
  'investigate',
  'act',
  'recover',
  'extend',
  'done',
] as const;

/** One of {@link STAGES}. */
export type Stage = (typeof STAGES)[number];

/** The satellite whose heater fails, and the telemetry that shows it. */
const SATELLITE = 'kestrel-1';
const CHARGE = 'power.charge';
const HEATER = 'thermal.heater';
/** The procedure that repairs it. */
export const RECOVERY = `${PROCEDURES_FOLDER}/Battery recovery.procedure`;

/** The module id of the plugin that the last step installs. */
const PLUGIN = 'mc.debris';

/** A contact further away than this passes at the highest speed. */
const FAR = 10 * 60_000;

/**
 * The story that the Guide tells. It changes nothing in the mission but the speed of the clock:
 * the fault is in the simulation, and each step is over when the mission says so, whoever did it
 * and however. So the story also works for someone who takes another way.
 */
@Injectable()
export class Story {
  private readonly lookup = inject(DefaultLookup);
  private readonly clock = lookupSignal(MissionClock, this.lookup);
  private readonly fleet = lookupSignal(Fleet, this.lookup);
  private readonly telemetry = lookupSignal(TelemetrySource, this.lookup);
  private readonly alarms = lookupSignal(AlarmLog, this.lookup);
  private readonly passes = lookupSignal(PassPlan, this.lookup);
  private readonly procedures = lookupSignal(Procedures, this.lookup);
  private readonly selected = lookupSignal(Alarm, inject(GlobalContext).lookup);
  private readonly windows = inject(WindowManager);
  private readonly modules = inject(ModuleManager);
  private readonly current = signal<Stage>('ready');

  /** Where the story is. */
  readonly stage = this.current.asReadonly();

  private readonly satellite = computed(
    () =>
      this.fleet()
        ?.satellites()
        .find((s) => s.id === SATELLITE) ?? null,
  );
  /** The alarm that the story is about, once there is one. */
  readonly alarm = computed(
    () =>
      this.alarms()
        ?.all()
        .find(
          (a) => a.satellite.id === SATELLITE && a.point.id === CHARGE && a.severity() === 'alarm',
        ) ?? null,
  );
  /** Whether the fault has come and gone: the story needs a new shift. */
  readonly over = computed(() => this.stage() === 'ready' && this.alarm()?.clearedAt() != null);

  /** The last run on the satellite, if it did not come to its end. */
  readonly failed = computed(() => {
    const outcome = this.run()?.outcome();
    return outcome === 'failed' || outcome === 'stopped';
  });

  /** Whether the satellite is back within its limits, so that only the alarms are left. */
  readonly healthy = computed(() => this.alarms()?.condition(SATELLITE) === 'nominal');

  private readonly run = computed(() => {
    const run = this.procedures()?.run() ?? null;
    return run?.satellite.id === SATELLITE ? run : null;
  });
  private readonly running = computed(() => this.run()?.outcome() === 'running');

  /** Whether the present step is over. */
  private readonly arrived = computed(() => {
    switch (this.stage()) {
      case 'ready':
      case 'done':
        return false;
      case 'watch':
        return this.alarm() !== null;
      case 'notice':
        return this.selected()?.satellite.id === SATELLITE;
      case 'investigate':
        return this.running() || (this.procedures()?.isOpen(RECOVERY) ?? false);
      case 'act':
        return this.telemetry()?.value(SATELLITE, HEATER) === 0;
      case 'recover':
        return !this.alarms()
          ?.open()
          .some((a) => a.satellite.id === SATELLITE);
      case 'extend':
        return this.modules.isEnabled(PLUGIN);
    }
  });

  /**
   * The step to go to: the present one until it is over. A step and not a yes or no, which would
   * not change, and so go unnoticed, when the step after is over already.
   */
  private readonly next = computed((): Stage => {
    const stage = this.stage();
    return this.arrived() ? (STAGES[STAGES.indexOf(stage) + 1] ?? 'done') : stage;
  });

  /** How fast the clock should run now: fast while there is nothing to do but wait. */
  private readonly pace = computed((): ClockRate | null => {
    // Without the Guide there is nobody to tell why the clock changes its speed.
    if (this.stage() === 'ready' || !this.windows.isOpen(GUIDE_VIEW)) return null;
    switch (this.stage()) {
      case 'watch':
        return 60;
      case 'act':
        if (!this.running() || this.run()?.deciding()) return 1;
        return this.untilContact() > FAR ? 60 : 10;
      case 'recover':
        return this.running() || !this.healthy() ? 60 : 1;
      default:
        return 1;
    }
  });

  constructor() {
    effect(() => {
      const next = this.next();
      untracked(() => {
        this.current.set(next);
      });
    });
    effect(() => {
      const pace = this.pace();
      if (pace === null) return;
      untracked(() => this.clock()?.setRate(pace));
    });
  }

  start(): void {
    this.clock()?.setPaused(false);
    this.current.set('watch');
  }

  /** Ends the story without its last step. */
  finish(): void {
    this.current.set('done');
  }

  /** Leaves the story where it is. The mission goes on. */
  stop(): void {
    this.current.set('ready');
    this.clock()?.setRate(1);
  }

  showAlarm(): void {
    const alarm = this.alarm();
    if (alarm) this.alarms()?.show(alarm);
  }

  async openProcedure(): Promise<void> {
    await this.procedures()?.open(RECOVERY);
  }

  async runProcedure(): Promise<void> {
    const satellite = this.satellite();
    if (satellite && !this.running()) await this.procedures()?.start(RECOVERY, satellite);
  }

  private untilContact(): number {
    const next = this.passes()
      ?.upcoming()
      .find((p) => p.satellite.id === SATELLITE);
    return next ? next.start - (this.clock()?.time() ?? 0) : 0;
  }
}
