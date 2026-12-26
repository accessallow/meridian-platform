import { capability } from '@meridian/core';
import { DataObject } from '@meridian/resources';
import { Signal } from '@angular/core';
import { Procedure } from './procedure';

/** What the actions and the runner need of a procedure file. */
export interface ProcedureDocument extends DataObject {
  readonly procedure: Signal<Procedure>;
  /** What the procedure is called: its title, else the file's name. */
  readonly title: Signal<string>;
  /** The first thing that keeps it from running, or `null`. */
  readonly problem: Signal<string | null>;
}

/** Lookup key of procedure files: their editors and nodes carry them. */
export const ProcedureDocument = capability<ProcedureDocument>('mc.ProcedureFile');
