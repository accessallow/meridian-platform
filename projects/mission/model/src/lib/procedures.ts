import { Signal } from '@angular/core';
import { capability } from '@meridian/core';
import { Satellite } from './model';

/** How a run of a procedure stands. */
export type RunOutcome = 'running' | 'done' | 'failed' | 'stopped';

/** A run of a procedure on a satellite. */
export interface ProcedureProgress {
  readonly satellite: Satellite;
  readonly outcome: Signal<RunOutcome>;
  /** Whether it waits for the operator to say go or no-go. */
  readonly deciding: Signal<boolean>;
}

/** Procedures for modules that do not know their files. */
export interface Procedures {
  /** The last run on each satellite, under way or over. The newest is first. */
  readonly runs: Signal<readonly ProcedureProgress[]>;
  /** Whether the procedure at `path` is open in an editor. Reactive. */
  isOpen(path: string): boolean;
  /** Opens the procedure at `path`. Rejects if there is none. */
  open(path: string): Promise<void>;
  /** Opens it and runs it on `satellite`. Resolves when it has ended. */
  start(path: string, satellite: Satellite): Promise<void>;
}

/** Lookup key of the procedures. */
export const Procedures = capability<Procedures>('mc.Procedures');
