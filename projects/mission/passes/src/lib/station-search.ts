import { inject } from '@angular/core';
import { fuzzyMatch, QuickSearchItem, QuickSearchProvider } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import { Fleet, formatDegrees, formatMissionTime, PassPlan } from '@mc/model';
import { PassRequests } from './pass-requests';

/** Quick Search over the ground stations; shows the next pass over the one chosen. */
export class StationSearch implements QuickSearchProvider {
  private readonly lookup = inject(DefaultLookup);
  private readonly requests = inject(PassRequests);

  search(query: string): readonly QuickSearchItem[] {
    if (!query.trim()) return [];
    const passes = this.lookup.lookup(PassPlan)?.upcoming() ?? [];
    return (this.lookup.lookup(Fleet)?.stations() ?? []).flatMap((station) => {
      const match = fuzzyMatch(query, station.name);
      if (!match) return [];
      const next = passes.find((pass) => pass.station.id === station.id);
      const place = `${formatDegrees(station.latitude, 'latitude')}, ${formatDegrees(station.longitude, 'longitude')}`;
      return {
        id: station.id,
        title: station.name,
        detail: next
          ? `${next.satellite.name} at ${formatMissionTime(next.start).slice(11, 16)} UTC`
          : place,
        icon: 'mc-station',
        score: match.score,
        ranges: match.ranges,
        run: () => this.requests.show(station),
      };
    });
  }
}
