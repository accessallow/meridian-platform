import { Severity, Condition } from '@mc/model';

/** So many samples in a row must be beyond a limit before it counts, or within before it ends. */
const RAISE_SAMPLES = 3;
const CLEAR_SAMPLES = 10;

const RANK: Readonly<Record<Condition, number>> = { nominal: 0, warning: 1, alarm: 2 };

/** Something the {@link LimitWatch} noticed. */
export type LimitEvent =
  | {
      readonly kind: 'raised';
      readonly severity: Severity;
      readonly at: number;
      readonly value: number;
    }
  | { readonly kind: 'cleared'; readonly at: number };

/**
 * Watches the condition of one telemetry point, sample by sample. A single stray sample neither
 * raises nor clears anything. It depends only on the samples, not on when they are looked at, so
 * the same samples always give the same events.
 */
export class LimitWatch {
  private current: Condition = 'nominal';
  private beyond: { severity: Severity; at: number; count: number } | null = null;
  private within: { at: number; count: number } | null = null;

  /** Takes the next sample. Returns what it changed, if anything. */
  next(condition: Condition, at: number, value: number): LimitEvent | null {
    if (condition !== 'nominal' && RANK[condition] > RANK[this.current]) {
      this.within = null;
      const known = this.beyond;
      // The severity is the least of the samples in a row: what all of them agree on.
      const severity = known && RANK[known.severity] < RANK[condition] ? known.severity : condition;
      this.beyond = { severity, at: known?.at ?? at, count: (known?.count ?? 0) + 1 };
      if (this.beyond.count < RAISE_SAMPLES) return null;
      this.current = severity;
      const raised = { kind: 'raised', severity, at: this.beyond.at, value } as const;
      this.beyond = null;
      return raised;
    }
    this.beyond = null;
    if (condition !== 'nominal' || this.current === 'nominal') {
      this.within = null;
      return null;
    }
    this.within = { at: this.within?.at ?? at, count: (this.within?.count ?? 0) + 1 };
    if (this.within.count < CLEAR_SAMPLES) return null;
    const cleared = { kind: 'cleared', at: this.within.at } as const;
    this.within = null;
    this.current = 'nominal';
    return cleared;
  }
}
