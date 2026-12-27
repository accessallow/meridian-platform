import { quickSearchProvider, registerActions } from '@meridian/actions';
import { defineModule, mergeLayers, service, StartupTask } from '@meridian/core';
import { registerTemplates, templateCategory } from '@meridian/dialogs';
import {
  fileTemplateWizard,
  registerDataObjectFactory,
  registerHighlighters,
  registerMimeTypes,
  registerMultiViewElements,
  ResourceObject,
} from '@meridian/resources';
import { registerViews } from '@meridian/windows';
import { CommandLog, Procedures } from '@mc/model';
import { MissionLog } from './mission-log';
import { PROCEDURE_EXTENSION, PROCEDURE_MIME_TYPE } from './procedure';
import {
  exercisesAction,
  runProcedureAction,
  sendCommandAction,
  stopProcedureAction,
} from './procedure-actions';
import {
  ExerciseDesk,
  FLOW_ELEMENT,
  ProcedureDesk,
  RunDesk,
  SCREEN_ELEMENT,
} from './procedure-desk';
import { ProcedureRunner, RUNS_VIEW } from './procedure-runner';
import { SampleDelivery } from './sample-delivery';
import { PROCEDURES_FOLDER } from './samples';

/**
 * The `mc.procedures` module: the procedure file type with its Steps and Source, the runner, and
 * the command log.
 */
export const proceduresModule = defineModule({
  id: 'mc.procedures',
  displayName: 'Mission Control Procedures',
  description: 'Edits and runs command procedures, and logs every command.',
  version: '0.1.0',
  dependencies: {
    'meridian.actions': '^0.1.0',
    'meridian.core': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.explorer': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'meridian.output': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.resources': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.windows': '^0.1.0',
    'mc.model': '^0.1.0',
  },
  providers: [ExerciseDesk, MissionLog, ProcedureRunner, RunDesk],
  services: [
    service({ id: 'mc.procedures.desk', token: Procedures, useClass: ProcedureDesk }),
    service({ id: 'mc.procedures.samples', token: StartupTask, useClass: SampleDelivery }),
    service({
      id: 'mc.procedures.log',
      token: CommandLog,
      useFactory: (context) => context.injector.get(MissionLog),
    }),
  ],
  layer: mergeLayers(
    {
      QuickSearch: [
        quickSearchProvider('mc.procedures', {
          category: 'Procedures',
          position: 70,
          provider: () => import('./procedure-search').then((m) => m.ProcedureSearch),
        }),
      ],
      Icons: [
        {
          id: 'mc-procedure',
          attrs: {
            paths: ['M5 3h14v18H5z', 'M8 8l1 1 2-2', 'M13 8h3', 'M8 14l1 1 2-2', 'M13 14h3'],
          },
        },
        { id: 'mc-run', attrs: { paths: ['M7 4l13 8-13 8z'] } },
        { id: 'mc-stop', attrs: { paths: ['M6 6h12v12H6z'] } },
        { id: 'mc-step-running', attrs: { paths: ['M7 4l13 8-13 8z'], color: 'accent' } },
      ],
    },
    registerMimeTypes({
      mimeType: PROCEDURE_MIME_TYPE,
      extensions: [PROCEDURE_EXTENSION],
      displayName: 'Procedure',
      icon: 'mc-procedure',
      position: 100,
    }),
    registerDataObjectFactory(PROCEDURE_MIME_TYPE, () =>
      import('./procedure-file').then(
        (m) => (resource: ResourceObject) => new m.ProcedureFile(resource),
      ),
    ),
    registerMultiViewElements(
      {
        id: 'steps',
        mimeType: PROCEDURE_MIME_TYPE,
        displayName: 'Steps',
        position: 100,
        component: () => import('./steps-element').then((m) => m.StepsElement),
      },
      {
        id: FLOW_ELEMENT,
        mimeType: PROCEDURE_MIME_TYPE,
        displayName: 'Flow',
        position: 110,
        component: () => import('./flow-element').then((m) => m.FlowElement),
      },
      {
        id: SCREEN_ELEMENT,
        mimeType: PROCEDURE_MIME_TYPE,
        displayName: 'Screen',
        position: 120,
        component: () => import('./screen-element').then((m) => m.ScreenElement),
      },
    ),
    registerHighlighters({
      mimeType: PROCEDURE_MIME_TYPE,
      tokenizer: () => import('./highlighter').then((m) => m.tokenize),
    }),
    templateCategory('mission', 'Mission', 100),
    registerTemplates({
      id: 'mc.procedure',
      category: 'mission',
      displayName: 'Procedure',
      description: 'Steps for one satellite: checks, waits, decisions and commands.',
      icon: 'mc-procedure',
      wizard: () =>
        fileTemplateWizard({
          title: 'New Procedure',
          name: 'New procedure',
          location: PROCEDURES_FOLDER,
          extension: PROCEDURE_EXTENSION,
          content: 'title New procedure\n\nwait contact\nsend system.ping\n',
        }),
    }),
    registerViews({
      id: 'mc.proceduresView',
      component: () => import('./procedures-view').then((m) => m.ProceduresView),
      mode: 'explorer',
      displayName: 'Procedures',
      icon: 'mc-procedure',
      openAtStartup: true,
      menuPosition: 105,
    }),
    registerViews({
      id: RUNS_VIEW,
      component: () => import('./runs-view').then((m) => m.RunsView),
      mode: 'output',
      displayName: 'Running Procedures',
      icon: 'mc-run',
      openAtStartup: true,
      menuPosition: 106,
    }),
    registerActions(runProcedureAction, stopProcedureAction, exercisesAction, sendCommandAction),
  ),
});
