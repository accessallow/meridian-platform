import { Signal } from '@angular/core';
import { capability } from '@meridian/core';
import { GroundStation, Satellite } from './model';

/** A satellite above the horizon of a ground station: the time in which they can talk. */
export interface Pass {
  readonly id: string;
  readonly satellite: Satellite;
  readonly station: GroundStation;
  /** Mission time in epoch milliseconds, as the others. */
  readonly start: number;
  /** When the satellite stands highest. */
  readonly peak: number;
  readonly end: number;
  /** In degrees above the horizon. */
  readonly maxElevation: number;
}

/** Lookup key of passes: rows and bars of the Passes view carry them. */
export const Pass = capability<Pass>('mc.Pass');

/** What a booked pass is for. */
export type PassActivity = 'commanding' | 'downlink' | 'tracking';

/** A pass for which the station is reserved. */
export interface Booking {
  readonly pass: Pass;
  readonly activity: PassActivity;
}

/** The coming passes and which of them are booked. */
export interface PassPlan {
  /** The passes of the whole fleet that are not over, soonest first, for the next hours. */
  readonly upcoming: Signal<readonly Pass[]>;
  /** In the order of time. */
  readonly bookings: Signal<readonly Booking[]>;
  /**
   * Looks for passes in any period, a station at a time so that the page stays responsive.
   * `report` is told the part done, 0 to 1. Rejects when `signal` is aborted.
   */
  find(
    satellites: readonly Satellite[],
    stations: readonly GroundStation[],
    from: number,
    until: number,
    options?: { readonly signal?: AbortSignal; readonly report?: (done: number) => void },
  ): Promise<readonly Pass[]>;
  /** The booking of `pass`. Reactive. */
  bookingOf(pass: Pass): Booking | null;
  /** The booking that keeps `pass` from being booked: a station serves one at a time. Reactive. */
  conflictOf(pass: Pass): Booking | null;
  /** Throws if the station is taken. */
  book(pass: Pass, activity: PassActivity): void;
  cancel(pass: Pass): void;
}

/** Lookup key of the pass plan. */
export const PassPlan = capability<PassPlan>('mc.PassPlan');

/** The folder of actions in a pass's context menu. */
export const PASS_ACTIONS_FOLDER = 'Mission/Pass/Actions';

/** A pass activity in words. */
export function activityName(activity: PassActivity): string {
  return { commanding: 'Commanding', downlink: 'Data downlink', tracking: 'Tracking' }[activity];
}
