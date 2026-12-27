import { Signal, Type } from '@angular/core';
import { capability, LayerDefinition, MessageRef } from '@meridian/core';

/** The registry folder of operating screens. */
export const SCREENS_FOLDER = 'Mission/Screens';

/**
 * An operating screen: what a procedure is watched on. A procedure asks for it by its id, in the
 * line `screen <id>`. The component gets the satellite as its input:
 * `readonly satellite = input.required<Satellite>()`.
 */
export interface ScreenRegistration {
  /** The word after `screen` in a procedure. */
  readonly id: string;
  readonly displayName: MessageRef;
  /** Telemetry points to show at the top, by id. */
  readonly figures?: readonly string[];
  readonly position?: number;
  readonly component: () => Promise<Type<unknown>>;
}

/** Registers operating screens, for a module's `layer`. */
export function registerScreens(...screens: readonly ScreenRegistration[]): LayerDefinition {
  return {
    [SCREENS_FOLDER]: screens.map((screen) => ({
      id: screen.id,
      ...(screen.position === undefined ? {} : { position: screen.position }),
      attrs: { displayName: screen.displayName, figures: screen.figures ?? [] },
      instance: screen.component,
    })),
  };
}

/** A line of the command log. */
export interface LogEntry {
  /** Mission time. */
  readonly time: number;
  /** The satellite that it is about. The text does not name it. */
  readonly satelliteId: string;
  /** Command, answer, telemetry, operator, or a note of the procedure. */
  readonly kind: 'command' | 'answer' | 'operator' | 'step';
  readonly text: string;
  readonly good: boolean | null;
}

/** What was done to the fleet in this shift. */
export interface CommandLog {
  /** Oldest first; only the newest are kept. */
  readonly entries: Signal<readonly LogEntry[]>;
}

/** Lookup key of the command log. */
export const CommandLog = capability<CommandLog>('mc.CommandLog');
