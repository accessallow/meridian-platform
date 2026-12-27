import { Component, computed, inject } from '@angular/core';
import {
  ContributionOutlet,
  ContributionRegistry,
  I18nService,
  lookupSignal,
  MessageRef,
} from '@meridian/core';
import { MultiViewElementContext } from '@meridian/resources';
import { WindowManager } from '@meridian/windows';
import {
  AlarmLog,
  CommandLink,
  conditionOf,
  Exercises,
  formatMissionTime,
  formatValue,
  MissionClock,
  MissionFocus,
  PassPlan,
  SCREENS_FOLDER,
  TelemetrySource,
} from '@mc/model';
import { Reveal } from './flow-element';
import { SATELLITE_ICON, STEP_ICONS } from './flow-icons';
import { describeStep, Step } from './procedure';
import { ExerciseDesk } from './procedure-desk';
import { ProcedureFile } from './procedure-file';
import { ProcedureRunner } from './procedure-runner';

interface Figure {
  readonly name: string;
  readonly value: string;
  readonly tone?: 'warning' | 'alarm' | 'good';
}

/**
 * The Screen element of a procedure: its steps beside the operating screen that it asks for, with
 * the figures that matter and the buttons to hold and to abort.
 */
@Component({
  selector: 'mc-screen-element',
  imports: [ContributionOutlet, Reveal],
  templateUrl: './screen-element.html',
  styleUrl: './screen-element.css',
})
export class ScreenElement {
  private readonly runner = inject(ProcedureRunner);
  private readonly desk = inject(ExerciseDesk);
  private readonly windows = inject(WindowManager);
  private readonly i18n = inject(I18nService);
  private readonly screens = inject(ContributionRegistry).folder(SCREENS_FOLDER);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly clock = lookupSignal(MissionClock);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly link = lookupSignal(CommandLink);
  private readonly plan = lookupSignal(PassPlan);
  private readonly alarms = lookupSignal(AlarmLog);
  private readonly exercises = lookupSignal(Exercises);
  protected readonly data = inject(MultiViewElementContext).dataObject as ProcedureFile;
  protected readonly satelliteIcon = SATELLITE_ICON;

  /** The last run of this file. */
  protected readonly run = computed(() => {
    const run = this.runner.run();
    return run?.file === this.data ? run : null;
  });
  protected readonly running = computed(() => this.run()?.outcome() === 'running');
  /** Another procedure is running. */
  protected readonly busy = computed(() => this.runner.running() && !this.running());
  protected readonly satellite = computed(
    () => this.run()?.satellite ?? this.focus()?.satellite() ?? null,
  );
  protected readonly screen = computed(() => {
    const id = this.data.procedure().screen;
    return this.screens.entries().find((entry) => entry.id === id) ?? null;
  });
  protected readonly inputs = computed(() => ({ satellite: this.satellite() }));
  protected readonly known = computed(() =>
    this.screens.entries().map((entry) => ({
      id: entry.id,
      name: this.i18n.text(entry.attrs['displayName'] as MessageRef)(),
    })),
  );
  protected readonly maximized = computed(() => this.windows.layout().maximized !== null);

  /** The exercise for this procedure, until it has been run. */
  protected readonly exercise = computed(() => {
    if (this.run()) return null;
    const exercises = this.exercises();
    const title = this.data.title();
    const exercise = exercises?.all.find((e) => e.procedure === title);
    if (!exercise) return null;
    const started = exercises?.started(exercise.id) ?? false;
    return { ...exercise, started, starting: !started && this.desk.latest() === exercise.id };
  });

  private readonly time = computed(() => Math.floor((this.clock()?.time() ?? 0) / 1000) * 1000);

  protected readonly rows = computed(() => {
    const run = this.run();
    const steps = run?.steps ?? this.data.procedure().steps;
    const states = run?.states() ?? [];
    return steps.map((step, i) => {
      const state = states[i] ?? 'todo';
      const active = state === 'running' || state === 'failed';
      return {
        kind: step.kind,
        state,
        text: step.problem ?? describeStep(step),
        icon: STEP_ICONS[state === 'done' || state === 'failed' ? state : step.kind],
        value: active ? this.reading(step) : null,
        reveal: active ? (this.waiting() ?? '') : null,
      };
    });
  });
  protected readonly waiting = computed(() => {
    const run = this.run();
    const text = run?.waiting() ?? null;
    const period = run?.period() ?? null;
    if (text === null) return null;
    return period && period.until > this.time()
      ? `${text}, ${lasting(period.until - this.time())} left`
      : text;
  });
  protected readonly toGo = computed(() => {
    const left = this.rows().filter((row) => row.state !== 'done').length;
    return this.run() && left === 0 ? 'All done' : `${String(left)} to go`;
  });

  /** What stands at the top: the run, the contact, and the figures of the screen. */
  protected readonly figures = computed((): readonly Figure[] => {
    const satellite = this.satellite();
    if (!satellite) return [];
    const [run, time] = [this.run(), this.time()];
    const rows = this.rows();
    const at = rows.findIndex((row) => row.state !== 'done');
    const station = this.link()?.contact(satellite.id);
    const passes = this.plan()?.upcoming() ?? [];
    const pass = passes.find((p) => p.satellite.id === satellite.id && p.end > time);
    const telemetry = this.telemetry();
    const wanted = (this.screen()?.attrs['figures'] ?? []) as readonly string[];
    const open = (this.alarms()?.open() ?? []).filter((a) => a.satellite === satellite).length;
    return [
      {
        name: 'Step',
        value: `${String(at < 0 ? rows.length : at + 1)} of ${String(rows.length)}`,
      },
      {
        name: 'Running for',
        value: run ? lasting((run.ended() ?? time) - run.started) : '–',
      },
      { name: 'UTC', value: formatMissionTime(time).slice(11) },
      station
        ? {
            name: `Contact: ${station.name}`,
            value: pass ? `${lasting(pass.end - time)} left` : 'Now',
          }
        : {
            name: pass ? `Next contact: ${pass.station.name}` : 'Next contact',
            value: pass ? `in ${lasting(Math.max(0, pass.start - time))}` : '–',
          },
      ...wanted.flatMap((id): Figure[] => {
        const point = telemetry?.points.find((p) => p.id === id);
        if (!telemetry || !point) return [];
        const value = telemetry.value(satellite.id, id);
        const condition = conditionOf(point, value);
        return [
          {
            name: point.name,
            value: formatValue(point, value),
            ...(condition === 'nominal' ? {} : { tone: condition }),
          },
        ];
      }),
      { name: 'Alarms', value: `${String(open)} open`, tone: open ? 'alarm' : 'good' },
    ];
  });

  protected readonly status = computed(() => {
    const run = this.run();
    if (!run) return 'Ready to run';
    if (run.held()) return 'On hold';
    return { running: 'Running', done: 'Finished', failed: 'Failed', stopped: 'Stopped' }[
      run.outcome()
    ];
  });

  protected start(): void {
    const satellite = this.focus()?.satellite();
    if (satellite) void this.runner.start(this.data, satellite);
  }

  protected startExercise(): void {
    const exercise = this.exercise();
    if (exercise) void this.desk.start(exercise);
  }

  protected hold(): void {
    this.runner.hold(!this.run()?.held());
  }

  protected abort(): void {
    this.runner.stop();
  }

  protected maximize(): void {
    this.windows.toggleMaximize();
  }

  /** The value that a step compares, as it is now. */
  private reading({ action }: Step): string | null {
    if (action?.kind !== 'check' && action?.kind !== 'verify') return null;
    const satellite = this.satellite();
    const { point } = action.comparison;
    const value = satellite ? this.telemetry()?.value(satellite.id, point.id) : undefined;
    return `Now ${formatValue(point, value ?? NaN)}`;
  }
}

/** A period as `04:05`, or `1:04:05` from an hour on. */
function lasting(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${String(h)}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}
