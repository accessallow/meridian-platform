import { inject, Injector } from '@angular/core';
import { defineAction, registerActions, submenu } from '@meridian/actions';
import { LayerDefinition, mergeLayers } from '@meridian/core';
import { registerTemplates, templateCategory } from '@meridian/dialogs';

const tasks = () => import('./sample-tasks');
const SAMPLES_MENU = 'Menu/Tools/Samples';

/** Runs a sample task with the module's injector; the task's code loads on first use. */
function lazy(run: (m: Awaited<ReturnType<typeof tasks>>, injector: Injector) => unknown) {
  return () => {
    const injector = inject(Injector);
    return tasks().then((m) => {
      void run(m, injector);
    });
  };
}

/** Tools › Samples › Run Sample Task. */
export const runSampleTaskAction = defineAction({
  id: 'crm.samples.runTask',
  category: 'Tools',
  displayName: 'Run Sample &Task',
  icon: 'tasks',
  references: [{ path: SAMPLES_MENU, position: 100 }],
  perform: lazy((m, injector) => m.runSampleTask(injector)),
});

/** Tools › Samples › Count Primes in a Worker. */
export const countPrimesAction = defineAction({
  id: 'crm.samples.countPrimes',
  category: 'Tools',
  displayName: 'Count &Primes in a Worker',
  icon: 'refresh',
  references: [{ path: SAMPLES_MENU, position: 200 }],
  perform: lazy((m, injector) => m.countPrimesInWorker(injector)),
});

/** Tools › Samples › Throw an Error. */
export const throwErrorAction = defineAction({
  id: 'crm.samples.throwError',
  category: 'Tools',
  displayName: 'Throw an &Error',
  icon: 'error',
  references: [{ path: SAMPLES_MENU, position: 300 }],
  perform: lazy((m) => {
    m.throwSampleError();
  }),
});

/** The Phase 5 samples: the Tools › Samples menu and the Sample Account template. */
export const SAMPLE_LAYER: LayerDefinition = mergeLayers(
  { 'Menu/Tools': [submenu('Samples', 'Samples', 900)] },
  registerActions(runSampleTaskAction, countPrimesAction, throwErrorAction),
  templateCategory('crm.samples', 'CRM Samples', 100),
  registerTemplates({
    id: 'crm.samples.account',
    category: 'crm.samples',
    displayName: 'Sample Account',
    description:
      'A business or a person, added to the Accounts folder of the Sample Explorer. Shows a ' +
      'branching wizard with validation and an asynchronous finish.',
    icon: 'users',
    position: 100,
    wizard: () => import('./sample-wizard').then((m) => m.sampleAccountWizard),
  }),
);
