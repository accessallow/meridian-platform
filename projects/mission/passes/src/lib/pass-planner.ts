import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { NotificationService } from '@meridian/notifications';
import {
  activityName,
  Booking,
  Fleet,
  formatMissionTime,
  GroundStation,
  MissionClock,
  Pass,
  PassActivity,
  PassPlan,
  Satellite,
} from '@mc/model';
import { orbitOf, passesOver } from '@mc/orbit';

const MINUTE = 60_000;
/** The coming passes are known this far ahead. */
export const HORIZON = 12 * 60 * MINUTE;
/** They are looked up again this often, by mission time. */
const REFRESH = 30 * MINUTE;
/** A station needs this long to turn its antenna from one satellite to the next. */
const TURNAROUND = 2 * MINUTE;
/** The operator is reminded of a booked pass this long before it begins. */
const REMINDER = 2 * MINUTE;

/** Lets the page answer the user between two pieces of work. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve));

/** The pass plan of the shift: the coming passes, computed from the orbits, and the bookings. */
@Injectable()
export class PassPlanner implements PassPlan {
  private readonly fleet = lookupSignal(Fleet, inject(DefaultLookup));
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  private readonly notifications = inject(NotificationService);
  private readonly found = signal<readonly Pass[]>([]);
  private readonly booked = signal<readonly Booking[]>([]);
  private readonly reminded = new Set<string>();
  private search: AbortController | null = null;

  /** Mission time in whole seconds. */
  private readonly now = computed(() => Math.floor((this.clock()?.time() ?? 0) / 1000) * 1000);
  readonly upcoming = computed(() => {
    const now = this.now();
    return this.found().filter((p) => p.end > now);
  });
  readonly bookings = this.booked.asReadonly();

  constructor() {
    const period = computed(() => Math.floor(this.now() / REFRESH) * REFRESH);
    effect(() => {
      const [fleet, from] = [this.fleet(), period()];
      const satellites = fleet?.satellites() ?? [];
      const stations = fleet?.stations() ?? [];
      if (from === 0) return;
      untracked(() => {
        void this.refresh(satellites, stations, from);
      });
    });
    effect(() => {
      const now = this.now();
      const due = this.booked().filter((b) => b.pass.start - REMINDER <= now && b.pass.end > now);
      untracked(() => {
        due.forEach((booking) => {
          this.remind(booking);
        });
      });
    });
  }

  async find(
    satellites: readonly Satellite[],
    stations: readonly GroundStation[],
    from: number,
    until: number,
    options: { readonly signal?: AbortSignal; readonly report?: (done: number) => void } = {},
  ): Promise<readonly Pass[]> {
    const passes: Pass[] = [];
    // From a whole minute, so that every search finds a pass at the very same time, and by one id.
    const first = Math.floor(from / MINUTE) * MINUTE;
    const total = satellites.length * stations.length;
    let done = 0;
    for (const satellite of satellites) {
      for (const station of stations) {
        await pause();
        options.signal?.throwIfAborted();
        for (const window of passesOver(
          orbitOf(satellite),
          station,
          station.minElevation,
          first,
          until,
        )) {
          const minute = Math.round(window.peak / MINUTE);
          const id = `${satellite.id}/${station.id}/${String(minute)}`;
          passes.push({ id, satellite, station, ...window });
        }
        options.report?.(++done / total);
      }
    }
    return passes.sort((a, b) => a.start - b.start);
  }

  bookingOf(pass: Pass): Booking | null {
    return this.booked().find((b) => b.pass.id === pass.id) ?? null;
  }

  conflictOf(pass: Pass): Booking | null {
    return (
      this.booked().find(
        ({ pass: other }) =>
          other.id !== pass.id &&
          other.station.id === pass.station.id &&
          other.start - TURNAROUND < pass.end &&
          pass.start - TURNAROUND < other.end,
      ) ?? null
    );
  }

  book(pass: Pass, activity: PassActivity): void {
    const conflict = untracked(() => this.conflictOf(pass));
    if (conflict) {
      throw new Error(
        `${pass.station.name} is booked for ${conflict.pass.satellite.name} at that time.`,
      );
    }
    this.booked.update((all) =>
      [...all.filter((b) => b.pass.id !== pass.id), { pass, activity }].sort(
        (a, b) => a.pass.start - b.pass.start,
      ),
    );
  }

  cancel(pass: Pass): void {
    this.reminded.delete(pass.id);
    this.booked.update((all) => all.filter((b) => b.pass.id !== pass.id));
  }

  private async refresh(
    satellites: readonly Satellite[],
    stations: readonly GroundStation[],
    from: number,
  ): Promise<void> {
    this.search?.abort();
    const search = new AbortController();
    this.search = search;
    try {
      const until = from + REFRESH + HORIZON;
      const passes = await this.find(satellites, stations, from, until, { signal: search.signal });
      this.found.set(passes);
    } catch (error) {
      // A newer search has taken over.
      if (!search.signal.aborted) throw error;
    }
  }

  private remind({ pass, activity }: Booking): void {
    if (this.reminded.has(pass.id)) return;
    this.reminded.add(pass.id);
    this.notifications.notify({
      title: `${pass.satellite.name} over ${pass.station.name}`,
      detail: `${activityName(activity)}, from ${formatMissionTime(pass.start).slice(11)} UTC`,
      category: 'info',
    });
  }
}
