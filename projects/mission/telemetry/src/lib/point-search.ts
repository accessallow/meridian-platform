import { inject } from '@angular/core';
import { fuzzyMatch, QuickSearchItem, QuickSearchProvider } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import { WindowManager } from '@meridian/windows';
import { formatValue, MissionFocus, TelemetrySource } from '@mc/model';
import { openChart } from './chart-view-id';

/** Quick Search over the telemetry points of the satellite in focus; opens a chart. */
export class PointSearch implements QuickSearchProvider {
  private readonly lookup = inject(DefaultLookup);
  private readonly windows = inject(WindowManager);

  search(query: string): readonly QuickSearchItem[] {
    const satellite = this.lookup.lookup(MissionFocus)?.satellite();
    const telemetry = this.lookup.lookup(TelemetrySource);
    if (!satellite || !telemetry || !query.trim()) return [];
    return telemetry.points.flatMap((point) => {
      const name = fuzzyMatch(query, point.name);
      const match = name ?? fuzzyMatch(query, point.subsystem);
      if (!match) return [];
      return {
        id: point.id,
        title: point.name,
        detail: `${satellite.name} · ${formatValue(point, telemetry.value(satellite.id, point.id))}`,
        icon: 'mc-point',
        score: match.score,
        ranges: name?.ranges ?? [],
        run: async () => {
          await openChart(this.windows, { satellite, point });
        },
      };
    });
  }
}
