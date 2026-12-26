import { inject, Injector } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import {
  MissionFocus,
  Pass,
  PASS_ACTIONS_FOLDER,
  PassPlan,
  SATELLITE_ACTIONS_FOLDER,
} from '@mc/model';

const plan = () => inject(DefaultLookup).lookup(PassPlan);

/** Plan Pass: the wizard, for the satellite in focus. */
export const planPassAction = defineAction({
  id: 'mc.pass.planForSatellite',
  category: 'Mission',
  displayName: 'Plan &Pass…',
  icon: 'mc-pass',
  references: [
    { path: 'Menu/Mission', position: 300 },
    { path: 'Toolbars/Mission', position: 300 },
    { path: SATELLITE_ACTIONS_FOLDER, position: 300 },
  ],
  perform: async () => {
    const injector = inject(Injector);
    const satellite = injector.get(DefaultLookup).lookup(MissionFocus)?.satellite();
    const { planPass } = await import('./plan-wizard');
    await planPass(injector, satellite ? { satellite } : {});
  },
});

/** Book: what the selected pass is for. */
export const bookPassAction = defineAction<Pass>({
  id: 'mc.pass.plan',
  category: 'Mission',
  displayName: '&Book Pass…',
  icon: 'mc-pass',
  context: { key: Pass, cardinality: 'one' },
  references: [{ path: PASS_ACTIONS_FOLDER, position: 100 }],
  enabledWhen: ([pass]) => pass !== undefined && plan()?.conflictOf(pass) === null,
  perform: async ([pass]) => {
    const injector = inject(Injector);
    const { planPass } = await import('./plan-wizard');
    if (pass) await planPass(injector, { pass });
  },
});

/** Cancel Booking: the station is free again. */
export const cancelBookingAction = defineAction<Pass>({
  id: 'mc.pass.cancel',
  category: 'Mission',
  displayName: '&Cancel Booking',
  context: { key: Pass, cardinality: 'many' },
  references: [{ path: PASS_ACTIONS_FOLDER, position: 110 }],
  enabledWhen: (passes) => passes.some((pass) => plan()?.bookingOf(pass)),
  perform: (passes) => {
    const target = plan();
    for (const pass of passes) target?.cancel(pass);
  },
});
