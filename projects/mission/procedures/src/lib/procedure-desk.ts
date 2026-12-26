import { inject, Injectable } from '@angular/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { DataObjects, DOCUMENT_VIEW_ID } from '@meridian/resources';
import { WindowManager } from '@meridian/windows';
import { Procedures, Satellite } from '@mc/model';
import { ProcedureDocument } from './procedure-key';
import { ProcedureRunner } from './procedure-runner';

/** The element of the editor that shows a run: the procedure and the satellite as a mimic diagram. */
export const FLOW_ELEMENT = 'flow';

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
  await file.open({ element: FLOW_ELEMENT });
  await runner.start(file, satellite);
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
