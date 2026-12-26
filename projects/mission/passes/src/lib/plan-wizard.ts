import { Injector, signal, WritableSignal } from '@angular/core';
import { DefaultLookup } from '@meridian/core';
import { DialogDisplayer, WizardDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import {
  activityName,
  Fleet,
  formatMissionTime,
  MissionClock,
  Pass,
  PassPlan,
  Satellite,
} from '@mc/model';
import { ActivityPanel, SearchPanel, TargetPanel } from './plan-panels';
import { PlanDraft, PlanSource } from './plan-types';

/**
 * The Plan Pass wizard: for which satellite, one of its passes, and what for. Opened on a pass
 * it asks only the last.
 */
export function planWizard(
  source: PlanSource,
  draft: WritableSignal<PlanDraft>,
  fixed: boolean,
  notifications: NotificationService,
): WizardDescriptor<Pass> {
  const inputs = { draft, source };
  const problem = () => {
    const { pass } = draft();
    if (!pass) return 'Choose a pass.';
    const conflict = source.plan.conflictOf(pass);
    return conflict
      ? `${pass.station.name} is booked for ${conflict.pass.satellite.name} at that time.`
      : null;
  };
  return new WizardDescriptor<Pass>({
    title: 'Plan Pass',
    width: '720px',
    panels: () => [
      ...(fixed
        ? []
        : [
            { id: 'target', title: 'Satellite', component: () => TargetPanel, inputs },
            { id: 'pass', title: 'Pass', component: () => SearchPanel, inputs, validate: problem },
          ]),
      {
        id: 'activity',
        title: 'Activity',
        component: () => ActivityPanel,
        inputs,
        validate: problem,
      },
    ],
    finish: () => {
      const { pass, activity } = draft();
      if (!pass) throw new Error('Choose a pass.');
      source.plan.book(pass, activity);
      notifications.notify({
        title: 'Pass booked',
        detail: `${pass.satellite.name} over ${pass.station.name} at ${formatMissionTime(
          pass.start,
        ).slice(11, 16)} UTC, for ${activityName(activity).toLowerCase()}`,
        category: 'success',
      });
      return pass;
    },
  });
}

/** Opens the wizard for a pass, or for a satellite whose passes it then looks for. */
export async function planPass(
  injector: Injector,
  about: { readonly pass?: Pass; readonly satellite?: Satellite },
): Promise<void> {
  const lookup = injector.get(DefaultLookup);
  const [plan, fleet, clock] = [
    lookup.lookup(PassPlan),
    lookup.lookup(Fleet),
    lookup.lookup(MissionClock),
  ];
  const satellites = fleet?.satellites() ?? [];
  const satellite = about.pass?.satellite ?? about.satellite ?? satellites[0];
  if (!plan || !fleet || !clock || !satellite) throw new Error('There is no fleet to plan for.');
  const source = { plan, satellites, stations: fleet.stations(), from: clock.now() };
  const pass = about.pass ?? null;
  const draft = signal<PlanDraft>({
    satellite,
    station: null,
    hours: 12,
    pass,
    activity: (pass && plan.bookingOf(pass)?.activity) ?? 'commanding',
  });
  await injector
    .get(DialogDisplayer)
    .runWizard(planWizard(source, draft, pass !== null, injector.get(NotificationService)));
}
