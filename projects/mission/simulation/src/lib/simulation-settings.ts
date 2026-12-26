import { computed, inject, Injectable } from '@angular/core';
import { PreferencesService } from '@meridian/core';
import { DisplayUnit, Limits, TelemetryPoint } from '@mc/model';

/** The bounds of a telemetry point, from the lowest to the highest. */
export const LIMIT_KEYS = ['alarmLow', 'warningLow', 'warningHigh', 'alarmHigh'] as const;

/** Changed limits by telemetry point. */
export type LimitChanges = Readonly<Record<string, Limits>>;

const FAHRENHEIT: DisplayUnit = { unit: '°F', factor: 1.8, offset: 32 };

/** What is wrong with `limits`, or `null`: every bound a number, and none below the one before. */
export function limitsProblem(limits: Limits): string | null {
  const bounds = LIMIT_KEYS.flatMap((key) => limits[key] ?? []);
  if (!bounds.every(Number.isFinite)) return 'Enter a number.';
  return bounds.every((bound, i) => i === 0 || bound >= (bounds[i - 1] ?? bound))
    ? null
    : 'Each limit must not be lower than the one before it.';
}

/** What the operator chose in Options › Mission Control. Everything here is reactive. */
@Injectable()
export class SimulationSettings {
  private readonly preferences = inject(PreferencesService).forModule('mc.simulation');
  /** Temperatures in °F, not °C. */
  readonly fahrenheit = this.preferences.get('fahrenheit', false);
  /** The clock shows the day of the year, as operators often write dates. */
  readonly dayOfYear = this.preferences.get('dayOfYear', false);
  readonly limits = this.preferences.get<unknown>('limits', null);

  /** The changed limits that make sense: what is stored may be of another version. */
  private readonly changes = computed((): LimitChanges => {
    const stored = this.limits();
    return typeof stored === 'object' && stored !== null ? (stored as LimitChanges) : {};
  });

  /** The limits of `point` as they are now. Only the bounds it was made with can change. */
  limitsOf(point: TelemetryPoint): Limits | undefined {
    const [standard, change] = [point.limits, this.changes()[point.id]];
    if (!standard || !change) return standard;
    const limits: Record<string, number> = {};
    for (const key of LIMIT_KEYS) {
      const value: unknown = change[key];
      if (standard[key] !== undefined)
        limits[key] = typeof value === 'number' ? value : standard[key];
    }
    return limitsProblem(limits) === null ? limits : standard;
  }

  /** `point` with these settings: its limits and unit follow them wherever it is used. */
  apply(point: TelemetryPoint): TelemetryPoint {
    const limitsOf = () => this.limitsOf(point);
    const displayOf = () => (point.unit === '°C' && this.fahrenheit() ? FAHRENHEIT : undefined);
    if (!point.limits && point.unit !== '°C') return point;
    return Object.defineProperties(
      { ...point },
      {
        ...(point.limits ? { limits: { get: limitsOf, enumerable: true } } : {}),
        display: { get: displayOf, enumerable: true },
      },
    );
  }
}
