import { inject } from '@angular/core';
import { fuzzyMatch, QuickSearchItem, QuickSearchProvider } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import { WindowManager } from '@meridian/windows';
import { Fleet, MissionFocus } from '@mc/model';

/** Quick Search over the satellites by name and payload; every view follows to the one chosen. */
export class SatelliteSearch implements QuickSearchProvider {
  private readonly lookup = inject(DefaultLookup);
  private readonly windows = inject(WindowManager);

  search(query: string): readonly QuickSearchItem[] {
    if (!query.trim()) return [];
    return (this.lookup.lookup(Fleet)?.satellites() ?? []).flatMap((satellite) => {
      const name = fuzzyMatch(query, satellite.name);
      const match = name ?? fuzzyMatch(query, satellite.payload);
      if (!match) return [];
      return {
        id: satellite.id,
        title: satellite.name,
        detail: satellite.payload,
        icon: 'mc-satellite',
        score: match.score,
        ranges: name?.ranges ?? [],
        run: async () => {
          this.lookup.lookup(MissionFocus)?.select(satellite);
          // Shown but not activated: an active view brings its own selection, which is the old one.
          await this.windows.open('mc.fleetView', { activate: false });
        },
      };
    });
  }
}
