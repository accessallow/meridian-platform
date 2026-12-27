import { Surroundings } from './spacecraft';

/** What a satellite says about a command. */
export interface Answer {
  readonly accepted: boolean;
  readonly detail: string;
}

export const accepted = (detail: string): Answer => ({ accepted: true, detail });
export const refused = (detail: string): Answer => ({ accepted: false, detail });

/** What a step knows of the world, beyond the satellite itself. */
export interface Moment extends Surroundings {
  /** Mission time at the end of the step. */
  readonly time: number;
  /** Kilometres to the station in contact, or `null`. */
  readonly range: number | null;
  readonly rangeRate: number;
}

/**
 * A part of a simulated satellite in detail. It moves in the same fixed steps as the satellite, so
 * the same steps always give the same state.
 */
export interface CraftSystem {
  step(seconds: number, moment: Moment): void;
  /** Carries a command out, or returns `null` if it is for another system. */
  execute(commandId: string, time: number): Answer | null;
  /** The values that are telemetry points. */
  values(): Readonly<Record<string, number>>;
}

/** Moves `value` towards `goal`: after `time` seconds, 63 % of the way is behind it. */
export function approach(value: number, goal: number, seconds: number, time: number): number {
  return goal + (value - goal) * Math.exp(-seconds / time);
}
