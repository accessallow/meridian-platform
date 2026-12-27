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
  PassPlan,
  SCREENS_FOLDER,
  TelemetrySource,
} from '@mc/model';
import { Decision } from './decision';
import { Reveal } from './flow-element';
import { SATELLITE_ICON, STEP_ICONS } from './flow-icons';
import { describeStep, Step } from './procedure';
import { lasting, waitingFor } from './lasting';
import { ExerciseDesk, RunDesk } from './procedure-desk';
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
  imports: [ContributionOutlet, Decision, Reveal],
  templateUrl: './screen-element.html',
  styleUrl: './screen-element.css',
})
export class ScreenElement {
  private readonly runner = inject(ProcedureRunner);
  private readonly exerciseDesk = inject(ExerciseDesk);
  private readonly desk = inject(RunDesk);
  private readonly windows = inject(WindowManager);
  private readonly i18n = inject(I18nService);
  private readonly screens = inject(ContributionRegistry).folder(SCREENS_FOLDER);
  private readonly clock = lookupSignal(MissionClock);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly link = lookupSignal(CommandLink);
  private readonly plan = lookupSignal(PassPlan);
  private readonly alarms = lookupSignal(AlarmLog);
  private readonly exercises = lookupSignal(Exercises);
  protected readonly data = inject(MultiViewElementContext).dataObject as ProcedureFile;
  protected readonly satelliteIcon = SATELLITE_ICON;

  /** The run of this file that is on show. */
  protected readonly run = computed(() => this.desk.shown(this.data));
  protected readonly running = computed(() => this.run()?.outcome() === 'running');
  protected readonly ready = computed(() => this.desk.ready(this.data));
  /** The satellite of the next run. */
  private readonly target = computed(() => this.desk.target(this.data));
  protected readonly satellite = computed(() => this.run()?.satellite ?? this.target());
  /** Names the satellite if it is another one than the screen shows. */
  protected readonly runLabel = computed(() => {
    const target = this.target();
    return target && target !== this.satellite() ? `Run on ${target.name}` : 'Run';
  });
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
    return { ...exercise, started, starting: this.exerciseDesk.starting(exercise) };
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
    return run && waitingFor(run, this.time());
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
    if (!run) {
      const satellite = this.satellite();
      const other = satellite && this.runner.runningOn(satellite.id);
      return other ? `Busy with ${other.file.title()}` : 'Ready to run';
    }
    if (run.held()) return 'On hold';
    return { running: 'Running', done: 'Finished', failed: 'Failed', stopped: 'Stopped' }[
      run.outcome()
    ];
  });

  protected start(): void {
    const satellite = this.target();
    if (satellite) void this.desk.start(this.data, satellite);
  }

  protected startExercise(): void {
    const exercise = this.exercise();
    if (exercise) void this.exerciseDesk.start(exercise);
  }

  protected hold(): void {
    const run = this.run();
    if (run) this.runner.hold(run, !run.held());
  }

  protected abort(): void {
    const run = this.run();
    if (run) this.runner.stop(run);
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
