import {
  computed,
  DestroyRef,
  effect,
  EnvironmentInjector,
  inject,
  Injectable,
  signal,
  Signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import { abortError, isAbortError, ProgressService } from '@meridian/progress';
import { WindowManager } from '@meridian/windows';
import {
  CommandLink,
  formatMissionTime,
  formatValue,
  MissionClock,
  Pass,
  PassPlan,
  ProcedureProgress,
  RunOutcome,
  Satellite,
  TelemetrySource,
} from '@mc/model';
import { MissionLog } from './mission-log';
import { describeStep, holds, Step, StepAction } from './procedure';
import { ProcedureDocument } from './procedure-key';

/** Where a step of a run is. */
export type StepState = 'todo' | 'running' | 'done' | 'failed';

/** A period of mission time. */
export interface Period {
  readonly from: number;
  readonly until: number;
}

/** One run of a procedure on one satellite. */
export interface ProcedureRun extends ProcedureProgress {
  readonly file: ProcedureDocument;
  /** The steps as they were when it started: editing the file does not change a run. */
  readonly steps: readonly Step[];
  /** The state of each step. */
  readonly states: Signal<readonly StepState[]>;
  /** What the running step is waiting for, in words. */
  readonly waiting: Signal<string | null>;
  /** How long the running step waits, at most or at least, if that is known. */
  readonly period: Signal<Period | null>;
  /** Mission time at which it started and ended. */
  readonly started: number;
  readonly ended: Signal<number | null>;
  /** The operator wants it to wait before the next step. */
  readonly held: Signal<boolean>;
  /** The decision to make where the run is shown, and not in a dialog. */
  readonly question: Signal<string | null>;
}

/** What the operator does to a run. */
interface Controls {
  readonly held: WritableSignal<boolean>;
  readonly question: WritableSignal<string | null>;
  readonly answer: WritableSignal<'go' | 'no-go' | null>;
  readonly stop: () => void;
}

/** The id of the Running Procedures view. */
export const RUNS_VIEW = 'mc.runsView';

/** A step that did not come out as the procedure wants: it stops the run. */
class StepFailure extends Error {}

/**
 * Runs procedures by mission time: a pause of the clock pauses the runs too. Several can run at the
 * same time, one on each satellite. Every step goes to the command log.
 */
@Injectable()
export class ProcedureRunner {
  private readonly injector = inject(EnvironmentInjector);
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  private readonly telemetry = lookupSignal(TelemetrySource, inject(DefaultLookup));
  private readonly link = lookupSignal(CommandLink, inject(DefaultLookup));
  private readonly plan = lookupSignal(PassPlan, inject(DefaultLookup));
  private readonly log = inject(MissionLog);
  private readonly progress = inject(ProgressService);
  private readonly dialogs = inject(DialogDisplayer);
  private readonly notifications = inject(NotificationService);
  private readonly windows = inject(WindowManager);
  private readonly latest = signal<readonly ProcedureRun[]>([]);
  private readonly controls = new Map<ProcedureRun, Controls>();

  /** The last run on each satellite, under way or over. The newest is first. */
  readonly runs: Signal<readonly ProcedureRun[]> = this.latest.asReadonly();
  /** The runs under way. */
  readonly active = computed(() => this.latest().filter((run) => run.outcome() === 'running'));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const { stop } of [...this.controls.values()]) stop();
    });
  }

  /** The run under way on a satellite. Reactive. */
  runningOn(satelliteId: string): ProcedureRun | null {
    return this.active().find((run) => run.satellite.id === satelliteId) ?? null;
  }

  /** Lets a run wait before its next step, or go on. */
  hold(run: ProcedureRun, on: boolean): void {
    const held = this.controls.get(run)?.held;
    if (!held || untracked(held) === on) return;
    held.set(on);
    this.log.write(run.satellite, on ? 'Hold' : 'Go on', 'plain', undefined, 'operator');
  }

  /** Answers the {@link ProcedureRun.question} of a run. */
  answer(run: ProcedureRun, go: boolean): void {
    this.controls.get(run)?.answer.set(go ? 'go' : 'no-go');
  }

  /** Stops a run before its next step. */
  stop(run: ProcedureRun): void {
    this.controls.get(run)?.stop();
  }

  /** Runs the steps of `file` on `satellite`. Resolves with how it ended, and never rejects. */
  async start(
    file: ProcedureDocument,
    satellite: Satellite,
  ): Promise<'done' | 'failed' | 'stopped'> {
    await file.load();
    const problem = untracked(file.problem);
    if (problem) throw new Error(problem);
    if (untracked(() => this.runningOn(satellite.id))) {
      throw new Error(`A procedure is already running on ${satellite.name}.`);
    }
    const title = untracked(file.title);
    const { steps } = untracked(file.procedure);
    const states = signal<readonly StepState[]>(steps.map(() => 'todo'));
    const outcome = signal<RunOutcome>('running');
    const waiting = signal<string | null>(null);
    const period = signal<Period | null>(null, {
      equal: (a, b) => a?.from === b?.from && a?.until === b?.until,
    });
    const deciding = signal(false);
    const ended = signal<number | null>(null);
    const held = signal(false);
    const question = signal<string | null>(null);
    const run: ProcedureRun = {
      file,
      satellite,
      steps,
      states,
      outcome,
      waiting,
      period,
      deciding,
      started: this.now(),
      ended,
      held: held.asReadonly(),
      question: question.asReadonly(),
    };
    this.latest.update((runs) => [run, ...runs.filter((r) => r.satellite.id !== satellite.id)]);
    let began = 0;
    const wait = (text: string, until: number | null) => {
      waiting.set(text);
      period.set(until === null ? null : { from: began, until });
    };
    const mark = (index: number, state: StepState) => {
      states.update((all) => all.map((s, i) => (i === index ? state : s)));
    };
    const handle = this.progress.createHandle(`${title}: ${satellite.name}`, { cancellable: true });
    const controls: Controls = {
      held,
      question,
      answer: signal(null),
      stop: () => {
        handle.cancel();
      },
    };
    this.controls.set(run, controls);
    handle.start(steps.length);
    this.log.write(satellite, `${title} started`, 'plain', () => void file.open());
    let at = 0;
    try {
      for (const [index, step] of steps.entries()) {
        at = index;
        mark(index, 'running');
        if (untracked(held)) {
          waiting.set('On hold');
          await this.until(() => !held(), handle.signal);
          waiting.set(null);
        }
        began = this.now();
        handle.signal.throwIfAborted();
        const text = describeStep(step);
        handle.progress(text, index);
        this.log.write(satellite, `${String(index + 1)}. ${text}`);
        if (step.action?.kind === 'confirm') {
          deciding.set(true);
          waiting.set('Waiting for your decision');
          await this.decide(step.argument, run, controls, handle.signal).finally(() => {
            deciding.set(false);
          });
        } else if (step.action) {
          await this.perform(step.action, satellite, wait, handle.signal);
        }
        waiting.set(null);
        period.set(null);
        mark(index, 'done');
      }
      outcome.set('done');
      this.log.write(satellite, `${title} finished`, 'good');
      this.tell(
        `${satellite.name}: ${title} finished`,
        `All ${String(steps.length)} steps are done.`,
        'success',
      );
    } catch (error) {
      const stopped = isAbortError(error);
      const reason = stopped ? 'Stopped by the operator' : messageOf(error);
      waiting.set(null);
      period.set(null);
      mark(at, 'failed');
      outcome.set(stopped ? 'stopped' : 'failed');
      this.log.write(satellite, `${title} ended at step ${String(at + 1)}: ${reason}`, 'bad');
      if (!stopped) {
        this.tell(`${satellite.name}: ${title} ended at step ${String(at + 1)}`, reason, 'error');
      }
    } finally {
      this.controls.delete(run);
      held.set(false);
      ended.set(this.now());
      handle.finish();
    }
    return untracked(outcome) as 'done' | 'failed' | 'stopped';
  }

  private async perform(
    action: Exclude<StepAction, { kind: 'confirm' }>,
    satellite: Satellite,
    wait: (text: string, until: number | null) => void,
    abort: AbortSignal,
  ): Promise<void> {
    switch (action.kind) {
      case 'note':
        return;
      case 'check': {
        const { point } = action.comparison;
        const value = this.value(satellite, point.id);
        if (!holds(action.comparison, value)) {
          throw new StepFailure(`${point.name} is ${formatValue(point, value)}`);
        }
        return;
      }
      case 'wait': {
        const { duration } = action;
        if (duration === 'contact') {
          await this.until(() => {
            // The plan may know the next pass only a moment later.
            const next = this.nextContact(satellite);
            const text = next
              ? `${next.station.name} at ${formatMissionTime(next.start).slice(11)}`
              : 'Waiting for contact';
            wait(text, next?.start ?? null);
            return this.link()?.contact(satellite.id) != null;
          }, abort);
        } else {
          const end = this.now() + duration;
          wait(`Until ${formatMissionTime(end).slice(11)}`, end);
          await this.until(() => (this.clock()?.time() ?? 0) >= end, abort);
        }
        return;
      }
      case 'send': {
        const reply = await this.log.send(satellite, action.command);
        abort.throwIfAborted();
        if (!reply.accepted) throw new StepFailure(reply.detail);
        return;
      }
      case 'verify': {
        const { comparison, within } = action;
        const { point } = comparison;
        const end = this.now() + within;
        wait(`Until ${formatMissionTime(end).slice(11)} at the latest`, end);
        const met = () => holds(comparison, this.value(satellite, point.id));
        await this.until(() => met() || (this.clock()?.time() ?? 0) > end, abort);
        if (!untracked(met)) {
          const value = untracked(() => this.value(satellite, point.id));
          throw new StepFailure(`${point.name} is still ${formatValue(point, value)}`);
        }
      }
    }
  }

  /**
   * Asks for a decision: in a dialog if this is the only run. With others under way a dialog would
   * keep the operator from them, or take a key meant for something else, so the question waits
   * where the run is shown.
   */
  private async decide(
    question: string,
    { satellite }: ProcedureRun,
    controls: Controls,
    abort: AbortSignal,
  ): Promise<void> {
    const alone = untracked(this.active).length === 1;
    const answer = alone
      ? await this.dialogs.notify(
          new NotifyDescriptor.Confirmation(`${satellite.name}: ${question}`, {
            title: 'Go / no-go',
            options: [
              { id: 'go', label: '&Go', primary: true, accepts: true },
              { id: 'no-go', label: '&No-go' },
            ],
          }),
        )
      : await this.ask(question, satellite, controls, abort);
    if (answer !== 'go') throw new StepFailure('No-go');
    this.log.write(satellite, 'Go', 'good', undefined, 'operator');
  }

  private async ask(
    question: string,
    satellite: Satellite,
    { question: asked, answer }: Controls,
    abort: AbortSignal,
  ): Promise<string | null> {
    answer.set(null);
    asked.set(question);
    this.notifications.notify({
      title: `${satellite.name} waits for your decision`,
      detail: question,
      category: 'warning',
      actions: [{ label: 'Show', perform: () => void this.windows.open(RUNS_VIEW) }],
    });
    try {
      await this.until(() => answer() !== null, abort);
      return untracked(answer);
    } finally {
      asked.set(null);
    }
  }

  /** Reactive. */
  private nextContact(satellite: Satellite): Pass | undefined {
    return this.plan()
      ?.upcoming()
      .find((p) => p.satellite.id === satellite.id);
  }

  /** Resolves once `met` is true. It reads signals, and is looked at again when they change. */
  private until(met: () => boolean, abort: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      abort.throwIfAborted();
      const end = (settle: () => void) => {
        watcher.destroy();
        abort.removeEventListener('abort', stopped);
        settle();
      };
      const stopped = () => {
        end(() => {
          reject(abortError());
        });
      };
      const watcher = effect(
        () => {
          if (met()) {
            untracked(() => {
              end(resolve);
            });
          }
        },
        { injector: this.injector },
      );
      abort.addEventListener('abort', stopped);
    });
  }

  private value(satellite: Satellite, pointId: string): number {
    return this.telemetry()?.value(satellite.id, pointId) ?? NaN;
  }

  private now(): number {
    return untracked(this.clock)?.now() ?? 0;
  }

  private tell(title: string, detail: string, category: 'success' | 'error'): void {
    this.notifications.notify({
      title,
      detail,
      category,
      actions: [
        {
          label: 'Show log',
          perform: () => {
            this.log.show();
          },
        },
      ],
    });
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
