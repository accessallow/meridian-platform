import { capability } from '@meridian/core';
import { GroundStation } from './model';

/** Something a satellite can be told to do. */
export interface Command {
  /** As written in procedures, for example `'heater.reset'`. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Needs a decision before it is sent. */
  readonly critical?: boolean;
}

/** What a satellite answered to a command. */
export interface CommandReply {
  readonly accepted: boolean;
  readonly detail: string;
  /** Mission time at which it was carried out. */
  readonly at: number;
  readonly station: GroundStation;
}

/**
 * The way to a satellite. Commands only reach it while a ground station is in contact. The
 * simulator provides one; a module over a real ground segment could take its place.
 */
export interface CommandLink {
  readonly commands: readonly Command[];
  /** The ground station in contact with a satellite now, or `null`. Reactive. */
  contact(satelliteId: string): GroundStation | null;
  /** Rejects if there is no contact. A satellite may also answer that it did not accept it. */
  send(satelliteId: string, commandId: string): Promise<CommandReply>;
}

/** Lookup key of the command link. */
export const CommandLink = capability<CommandLink>('mc.CommandLink');
