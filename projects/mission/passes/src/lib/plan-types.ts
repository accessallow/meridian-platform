import { GroundStation, Pass, PassActivity, PassPlan, Satellite } from '@mc/model';

/** What the wizard collects. */
export interface PlanDraft {
  readonly satellite: Satellite;
  /** `null` for any station. */
  readonly station: GroundStation | null;
  readonly hours: number;
  readonly pass: Pass | null;
  readonly activity: PassActivity;
}

/** What the panels of the wizard work with. */
export interface PlanSource {
  readonly plan: PassPlan;
  readonly satellites: readonly Satellite[];
  readonly stations: readonly GroundStation[];
  readonly from: number;
}
