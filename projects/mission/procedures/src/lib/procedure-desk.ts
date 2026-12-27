import { inject, Injectable, signal } from '@angular/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { DataObjects, DOCUMENT_VIEW_ID, RESOURCE_PROVIDER } from '@meridian/resources';
import { WindowManager } from '@meridian/windows';
import { DefaultLookup } from '@meridian/core';
import { Exercise, Exercises, Fleet, MissionFocus, Procedures, Satellite } from '@mc/model';
import { ProcedureDocument } from './procedure-key';
import { ProcedureRunner } from './procedure-runner';
import { PROCEDURES_FOLDER, SAMPLE_PROCEDURES } from './samples';

/** The element of the editor that shows a run: the procedure and the satellite as a mimic diagram. */
export const FLOW_ELEMENT = 'flow';
/** The element that shows a run on the operating screen that the procedure asks for. */
export const SCREEN_ELEMENT = 'screen';

/** The element that shows a run of `file`. */
export function runElement(file: ProcedureDocument): string {
  return file.procedure().screen === null ? FLOW_ELEMENT : SCREEN_ELEMENT;
}

/**
 * Runs `file` on `satellite` and shows the run in its editor, or says what keeps it from running.
 */
export async function openAndRun(
  runner: ProcedureRunner,
  dialogs: DialogDisplayer,
  file: ProcedureDocument,
  satellite: Satellite,
): Promise<void> {
  await file.open();
  await file.load();
  const problem = file.problem();
  if (problem) {
    await dialogs.notify(
      new NotifyDescriptor.Message(problem, 'error', 'The procedure cannot run'),
    );
    return;
  }
  await file.open({ element: runElement(file) });
  await runner.start(file, satellite);
}

/** Brings the situation of an exercise about, and opens the procedure for it on its screen. */
@Injectable()
export class ExerciseDesk {
  private readonly lookup = inject(DefaultLookup);
  private readonly files = inject(DataObjects);
  private readonly storage = inject(RESOURCE_PROVIDER);
  private readonly asked = signal<string | null>(null);
  /** The exercise asked for last. It takes effect in the next step of the simulation. */
  readonly latest = this.asked.asReadonly();

  async start(exercise: Exercise): Promise<void> {
    const satellite = this.lookup
      .lookup(Fleet)
      ?.satellites()
      .find((s) => s.id === exercise.satelliteId);
    if (satellite) this.lookup.lookup(MissionFocus)?.select(satellite);
    this.lookup.lookup(Exercises)?.start(exercise.id);
    this.asked.set(exercise.id);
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
}

/** The procedures as other modules see them: by the paths of their files. */
@Injectable()
export class ProcedureDesk implements Procedures {
  private readonly files = inject(DataObjects);
  private readonly windows = inject(WindowManager);
  private readonly runner = inject(ProcedureRunner);
  private readonly dialogs = inject(DialogDisplayer);
  readonly run = this.runner.run;

  isOpen(path: string): boolean {
    return this.windows.isOpen(`${DOCUMENT_VIEW_ID}:${path}`);
  }

  async open(path: string): Promise<void> {
    await (await this.find(path)).open();
  }

  async start(path: string, satellite: Satellite): Promise<void> {
    await openAndRun(this.runner, this.dialogs, await this.find(path), satellite);
  }

  private async find(path: string): Promise<ProcedureDocument> {
    const file = (await this.files.findPath(path))?.lookup.lookup(ProcedureDocument);
    if (!file) throw new Error(`There is no procedure ${path}.`);
    return file;
  }
}
