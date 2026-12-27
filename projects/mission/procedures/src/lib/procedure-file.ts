import { computed, inject } from '@angular/core';
import { ContributionRegistry, DefaultLookup, lookupSignal } from '@meridian/core';
import { DataObject, ResourceObject } from '@meridian/resources';
import { CommandLink, SCREENS_FOLDER, TelemetrySource } from '@mc/model';
import { parseProcedure } from './procedure';
import { ProcedureDocument } from './procedure-key';

/** A procedure file: its text, and the steps read from it. */
export class ProcedureFile extends DataObject implements ProcedureDocument {
  private readonly telemetry = lookupSignal(TelemetrySource, inject(DefaultLookup));
  private readonly link = lookupSignal(CommandLink, inject(DefaultLookup));

  private readonly screens = inject(ContributionRegistry).folder(SCREENS_FOLDER);

  /** The steps, with what is wrong with any of them. Empty until the text has loaded. */
  readonly procedure = computed(() =>
    parseProcedure(this.text() ?? '', {
      points: this.telemetry()?.points ?? [],
      commands: this.link()?.commands ?? [],
      screens: this.screens.entries().map((entry) => entry.id),
    }),
  );
  /** What the procedure is called: its title, else the file's name. */
  readonly title = computed(() => this.procedure().title ?? this.displayName());
  /** The first thing that keeps it from running, or `null`. */
  readonly problem = computed(() => {
    const { steps, problems } = this.procedure();
    const step = steps.find((s) => s.problem !== null);
    if (problems[0]) return problems[0].problem;
    if (steps.length === 0) return 'The procedure has no steps.';
    return step ? `Step ${String(steps.indexOf(step) + 1)}: ${step.problem ?? ''}` : null;
  });

  constructor(resource: ResourceObject) {
    super(resource);
    this.content.add(this, ProcedureDocument);
  }
}
