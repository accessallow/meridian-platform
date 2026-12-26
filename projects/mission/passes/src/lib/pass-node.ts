import { Lookups } from '@meridian/core';
import { Node, property, propertySet } from '@meridian/nodes';
import {
  activityName,
  formatMissionTime,
  GroundStation,
  Pass,
  PASS_ACTIONS_FOLDER,
  PassPlan,
  Satellite,
} from '@mc/model';

const clock = (time: number) => formatMissionTime(time).slice(11);

/** How long a pass takes, for example `9 min 57 s`. */
export function durationOf(pass: Pass): string {
  const seconds = Math.round((pass.end - pass.start) / 1000);
  return `${String(Math.floor(seconds / 60))} min ${String(seconds % 60).padStart(2, '0')} s`;
}

/** Whether a pass is booked, in words, or what is in the way. Reads signals. */
export function planState(plan: PassPlan, pass: Pass): string {
  const booking = plan.bookingOf(pass);
  if (booking) return activityName(booking.activity);
  const conflict = plan.conflictOf(pass);
  return conflict ? `Station booked for ${conflict.pass.satellite.name}` : 'Free';
}

/**
 * A pass. Its lookup carries the satellite as well, so selecting a pass moves the mission focus,
 * and every view with it, to that satellite.
 */
export class PassNode extends Node {
  constructor(
    readonly pass: Pass,
    plan: PassPlan,
  ) {
    const { satellite, station } = pass;
    super({
      name: pass.id,
      displayName: `${satellite.name} over ${station.name}`,
      icon: 'mc-pass',
      lookup: Lookups.keyed([Pass, pass], [Satellite, satellite], [GroundStation, station]),
      actions: [{ folder: PASS_ACTIONS_FOLDER }],
      preferredAction: 'mc.pass.plan',
      propertySets: [
        propertySet('pass', 'Pass', [
          property({ id: 'start', displayName: 'Starts', value: () => clock(pass.start) }),
          property({ id: 'peak', displayName: 'Highest at', value: () => clock(pass.peak) }),
          property({ id: 'end', displayName: 'Ends', value: () => clock(pass.end) }),
          property({ id: 'duration', displayName: 'Duration', value: () => durationOf(pass) }),
          property({
            id: 'elevation',
            displayName: 'Highest elevation',
            description: 'The higher above the horizon, the better the link.',
            value: () => `${pass.maxElevation.toFixed(0)}°`,
          }),
          property({ id: 'plan', displayName: 'Plan', value: () => planState(plan, pass) }),
        ]),
      ],
    });
  }
}
