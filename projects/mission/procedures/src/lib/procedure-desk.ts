import { inject, Injectable, signal } from '@angular/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { DataObjects, DOCUMENT_VIEW_ID, RESOURCE_PROVIDER } from '@meridian/resources';
import { WindowManager } from '@meridian/windows';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { Exercise, Exercises, Fleet, MissionFocus, Procedures, Satellite } from '@mc/model';
import { ProcedureDocument } from './procedure-key';
import { ProcedureRun, ProcedureRunner } from './procedure-runner';
import { PROCEDURES_FOLDER, SAMPLE_PROCEDURES } from './samples';

/** The element of the editor that shows a run: the procedure and the satellite as a mimic diagram. */
export const FLOW_ELEMENT = 'flow';
/** The element that shows a run on the operating screen that the procedure asks for. */
export const SCREEN_ELEMENT = 'screen';

/** The element that shows a run of `file`. */
export function runElement(file: ProcedureDocument): string {
  return file.procedure().screen === null ? FLOW_ELEMENT : SCREEN_ELEMENT;
}

/** Brings the situation of an exercise about, and opens the procedure for it on its screen. */
@Injectable()
export class ExerciseDesk {
  private readonly lookup = inject(DefaultLookup);
  private readonly files = inject(DataObjects);
  private readonly storage = inject(RESOURCE_PROVIDER);
  private readonly asked = signal<readonly Exercise[]>([]);
  /** The exercises asked for whose satellite has not run a procedure since. */
  readonly pending = this.asked.asReadonly();

  async start(exercise: Exercise): Promise<void> {
    const satellite = this.lookup
      .lookup(Fleet)
      ?.satellites()
      .find((s) => s.id === exercise.satelliteId);
    if (satellite) this.lookup.lookup(MissionFocus)?.select(satellite);
    this.lookup.lookup(Exercises)?.start(exercise.id);
    this.asked.update((all) => [...all.filter((e) => e !== exercise), exercise]);
    const path = `${PROCEDURES_FOLDER}/${exercise.procedure}.procedure`;
    // The workspace may be older than the exercise, or the file deleted.
    if (!(await this.storage.stat(path))) {
      if (!(await this.storage.stat(PROCEDURES_FOLDER))) {
        await this.storage.createFolder(PROCEDURES_FOLDER);
      }
      await this.storage.write(path, SAMPLE_PROCEDURES[path] ?? '');
    }
    const file = (await this.files.findPath(path))?.lookup.lookup(ProcedureDocument);
    await file?.load();
    await file?.open({ element: runElement(file) });
  }

  /** Whether an exercise was asked for and has not taken effect: that is in the next step. */
  starting(exercise: Exercise): boolean {
    const started = this.lookup.lookup(Exercises)?.started(exercise.id) ?? false;
    return !started && this.asked().includes(exercise);
  }

  /** The operator has begun to work on a satellite. */
  taken(satellite: Satellite): void {
    this.asked.update((all) => all.filter((e) => e.satelliteId !== satellite.id));
  }
}

/** What runs where: which run an editor shows, and which satellite its procedure would run on. */
@Injectable()
export class RunDesk {
  private readonly lookup = inject(DefaultLookup);
  private readonly runner = inject(ProcedureRunner);
  private readonly exercises = inject(ExerciseDesk);
  private readonly dialogs = inject(DialogDisplayer);
  private readonly focus = lookupSignal(MissionFocus, this.lookup);
  private readonly fleet = lookupSignal(Fleet, this.lookup);

  /**
   * The satellite that `file` would run on: the one of an exercise that waits for this procedure,
   * whatever the operator looks at meanwhile, or else the one in focus. Reactive.
   */
  target(file: ProcedureDocument): Satellite | null {
    return this.waiting(file) ?? this.focus()?.satellite() ?? null;
  }

  /**
   * The run that an editor of `file` shows: the one on the satellite in focus, or else one under
   * way, or else the last one. Reactive.
   */
  shown(file: ProcedureDocument): ProcedureRun | null {
    const runs = this.runner.runs().filter((run) => run.file === file);
    const on = (satellite: Satellite | null | undefined) =>
      runs.find((run) => run.satellite.id === satellite?.id) ?? null;
    const waiting = this.waiting(file);
    if (waiting) return on(waiting);
    return (
      on(this.focus()?.satellite()) ??
      runs.find((run) => run.outcome() === 'running') ??
      runs[0] ??
      null
    );
  }

  /** Whether `file` can start now: its satellite is free, and its exercise has begun. Reactive. */
  ready(file: ProcedureDocument): boolean {
    const satellite = this.target(file);
    return (
      satellite !== null &&
      !this.runner.runningOn(satellite.id) &&
      !this.exercises.pending().some((e) => this.isFor(e, file) && this.exercises.starting(e))
    );
  }

  /** The run that Stop Procedure means: on the satellite in focus, or the only one. Reactive. */
  current(): ProcedureRun | null {
    const satellite = this.focus()?.satellite();
    const [first, second] = this.runner.active();
    const here = satellite ? this.runner.runningOn(satellite.id) : null;
    return here ?? (second ? null : (first ?? null));
  }

  /**
   * Runs `file` on `satellite` and shows the run in its editor, or says what keeps it from running.
   */
  async start(file: ProcedureDocument, satellite: Satellite): Promise<void> {
    await file.open();
    await file.load();
    const problem = file.problem();
    if (problem) {
      await this.dialogs.notify(
        new NotifyDescriptor.Message(problem, 'error', 'The procedure cannot run'),
      );
      return;
    }
    await file.open({ element: runElement(file) });
    this.lookup.lookup(MissionFocus)?.select(satellite);
    this.exercises.taken(satellite);
    await this.runner.start(file, satellite);
  }

  /** Brings a run to the front, with its satellite. */
  async show(run: ProcedureRun): Promise<void> {
    this.lookup.lookup(MissionFocus)?.select(run.satellite);
    await run.file.open({ element: runElement(run.file) });
  }

  private waiting(file: ProcedureDocument): Satellite | null {
    const exercise = this.exercises.pending().find((e) => this.isFor(e, file));
    const satellites = this.fleet()?.satellites() ?? [];
    return satellites.find((s) => s.id === exercise?.satelliteId) ?? null;
  }

  private isFor(exercise: Exercise, file: ProcedureDocument): boolean {
    return exercise.procedure === file.title();
  }
}

/** The procedures as other modules see them: by the paths of their files. */
@Injectable()
export class ProcedureDesk implements Procedures {
  private readonly files = inject(DataObjects);
  private readonly windows = inject(WindowManager);
  private readonly desk = inject(RunDesk);
  readonly runs = inject(ProcedureRunner).runs;

  isOpen(path: string): boolean {
    return this.windows.isOpen(`${DOCUMENT_VIEW_ID}:${path}`);
  }

  async open(path: string): Promise<void> {
    await (await this.find(path)).open();
  }

  async start(path: string, satellite: Satellite): Promise<void> {
    await this.desk.start(await this.find(path), satellite);
  }

  private async find(path: string): Promise<ProcedureDocument> {
    const file = (await this.files.findPath(path))?.lookup.lookup(ProcedureDocument);
    if (!file) throw new Error(`There is no procedure ${path}.`);
    return file;
  }
}
