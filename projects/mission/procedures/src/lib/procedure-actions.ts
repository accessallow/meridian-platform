import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import { DialogDisplayer, NotifyDescriptor } from '@meridian/dialogs';
import { loaderFolder } from '@meridian/resources';
import { Command, CommandLink, Exercises, Satellite, SATELLITE_ACTIONS_FOLDER } from '@mc/model';
import { MissionLog } from './mission-log';
import { PROCEDURE_MIME_TYPE } from './procedure';
import { ProcedureDocument } from './procedure-key';
import { ExerciseDesk, RunDesk } from './procedure-desk';
import { ProcedureRunner } from './procedure-runner';

/**
 * Run Procedure: the steps of the open or selected procedure, on the satellite in focus or that of
 * its exercise. Other satellites can be running theirs meanwhile.
 */
export const runProcedureAction = defineAction<ProcedureDocument>({
  id: 'mc.procedure.run',
  category: 'Mission',
  displayName: '&Run Procedure',
  icon: 'mc-run',
  keybinding: 'Ctrl+Alt+R',
  context: { key: ProcedureDocument, cardinality: 'one' },
  references: [
    { path: 'Menu/Mission', position: 200 },
    { path: 'Toolbars/Mission', position: 200 },
    { path: loaderFolder(PROCEDURE_MIME_TYPE, 'Actions'), position: 50 },
  ],
  enabledWhen: ([file]) => file !== undefined && inject(RunDesk).ready(file),
  perform: async ([file]) => {
    const desk = inject(RunDesk);
    const satellite = file && desk.target(file);
    if (satellite) await desk.start(file, satellite);
  },
});

/** Stop Procedure: the one on the satellite in focus, or the only one that runs. */
export const stopProcedureAction = defineAction({
  id: 'mc.procedure.stop',
  category: 'Mission',
  displayName: 'S&top Procedure',
  icon: 'mc-stop',
  references: [
    { path: 'Menu/Mission', position: 210 },
    { path: 'Toolbars/Mission', position: 210 },
  ],
  enabledWhen: () => inject(RunDesk).current() !== null,
  perform: () => {
    const run = inject(RunDesk).current();
    if (run) inject(ProcedureRunner).stop(run);
  },
});

/** Exercises: a situation that one of the procedures deals with. */
export const exercisesAction = defineAction({
  id: 'mc.exercises',
  category: 'Mission',
  displayName: '&Exercises',
  description: 'Brings a situation about, and opens the procedure for it',
  references: [{ path: 'Menu/Mission', position: 220 }],
  menuItems: () => {
    const [desk, runner] = [inject(ExerciseDesk), inject(ProcedureRunner)];
    const exercises = inject(DefaultLookup).lookup(Exercises);
    return (exercises?.all ?? []).map((exercise) => ({
      id: exercise.id,
      label: `${exercise.name}: ${exercise.procedure}`,
      // It would change the situation under a procedure that is at work on it.
      disabled: runner.runningOn(exercise.satelliteId) !== null && !exercises?.started(exercise.id),
      run: () => desk.start(exercise),
    }));
  },
  perform: () => undefined,
});

/** Send Command: a single command, by hand. The critical ones ask first. */
export const sendCommandAction = defineAction<Satellite>({
  id: 'mc.command.send',
  category: 'Mission',
  displayName: '&Send Command',
  context: { key: Satellite, cardinality: 'one' },
  references: [{ path: SATELLITE_ACTIONS_FOLDER, position: 200 }],
  menuItems: ([satellite]) => {
    const link = inject(DefaultLookup).lookup(CommandLink);
    const [log, dialogs] = [inject(MissionLog), inject(DialogDisplayer)];
    if (!satellite || !link) return [];
    if (!link.contact(satellite.id)) {
      return [{ id: 'none', label: 'Not in contact', disabled: true, run: () => undefined }];
    }
    return link.commands.map((command) => ({
      id: command.id,
      label: command.critical ? `${command.name}…` : command.name,
      run: () => sendByHand(log, dialogs, satellite, command),
    }));
  },
  perform: () => undefined,
});

async function sendByHand(
  log: MissionLog,
  dialogs: DialogDisplayer,
  satellite: Satellite,
  command: Command,
): Promise<void> {
  if (command.critical) {
    const answer = await dialogs.notify(
      new NotifyDescriptor.Confirmation(
        `Send “${command.name}” to ${satellite.name}? ${command.description}`,
        { title: 'Critical command', optionType: 'okCancel' },
      ),
    );
    if (answer !== 'ok') return;
  }
  log.show();
  // The log tells what came of it, also when it did not arrive.
  await log.send(satellite, command).catch(() => undefined);
}
