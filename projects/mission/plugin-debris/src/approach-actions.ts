import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { Alarm, ALARM_ACTIONS_FOLDER, Satellite, SATELLITE_ACTIONS_FOLDER } from '@mc/model';
import { isAbout, SHOW_APPROACH } from './approach';
import { ApproachRequests } from './approach-requests';
import { ApproachWatch } from './approach-watch';

const upcoming = () => inject(ApproachWatch).upcoming();

/** Show Approach: from an alarm of this plugin to the approach it is about. */
export const showApproachAction = defineAction<Alarm>({
  id: SHOW_APPROACH,
  category: 'Mission',
  displayName: 'Show Close A&pproach',
  icon: 'mc-approach',
  context: { key: Alarm, cardinality: 'one' },
  references: [{ path: ALARM_ACTIONS_FOLDER, position: 50 }],
  enabledWhen: ([alarm]) => alarm !== undefined && upcoming().some((a) => isAbout(alarm, a)),
  perform: async ([alarm]) => {
    const approach = alarm && upcoming().find((a) => isAbout(alarm, a));
    if (approach) await inject(ApproachRequests).show(approach);
  },
});

/** Next Close Approach: of the selected satellite. */
export const nextApproachAction = defineAction<Satellite>({
  id: 'mc.debris.next',
  category: 'Mission',
  displayName: '&Next Close Approach',
  icon: 'mc-approach',
  context: { key: Satellite, cardinality: 'one' },
  references: [
    { path: 'Menu/Debris', position: 200 },
    { path: SATELLITE_ACTIONS_FOLDER, position: 400 },
  ],
  enabledWhen: ([satellite]) => upcoming().some((a) => a.satellite.id === satellite?.id),
  perform: async ([satellite]) => {
    const approach = upcoming().find((a) => a.satellite.id === satellite?.id);
    if (approach) await inject(ApproachRequests).show(approach);
  },
});
