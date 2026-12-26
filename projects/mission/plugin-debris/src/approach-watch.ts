import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import {
  AlarmReport,
  AlarmSource,
  Fleet,
  formatMissionTime,
  formatValue,
  MissionClock,
  Satellite,
} from '@mc/model';
import { Orbit, orbitOf } from '@mc/orbit';
import { Approach, MISS_DISTANCE, riskOf, SCREENED, SHOW_APPROACH } from './approach';
import { DEBRIS } from './debris-data';
import { encounters, Track } from './screening';

const MINUTE = 60_000;
/** How far ahead approaches are known. */
const HORIZON = 6 * 60 * MINUTE;
/** How much is searched at a time, so that the console stays quick. */
const SPAN = 30 * MINUTE;

/** An approach is no news as long as it is the same one. */
const sameReports = (a: readonly AlarmReport[], b: readonly AlarmReport[]) =>
  a.length === b.length && a.every((r, i) => r.id === b[i]?.id && r.clearedAt === b[i].clearedAt);

/**
 * Looks for objects that will come close to the fleet, six hours ahead of the mission time. The
 * dangerous ones are reported to the alarm log.
 */
@Injectable()
export class ApproachWatch implements AlarmSource {
  private readonly lookup = inject(DefaultLookup);
  private readonly clock = lookupSignal(MissionClock, this.lookup);
  private readonly fleet = lookupSignal(Fleet, this.lookup);
  private readonly orbits = new Map<string, Orbit>();
  private readonly found = signal<readonly Approach[]>([]);
  /** The mission time at which the watch began, and up to which it has looked. */
  private readonly began = signal<number | null>(null);
  private readonly searched = signal(0);

  /** Mission time in whole seconds. */
  readonly second = computed(() => Math.floor((this.clock()?.time() ?? 0) / 1000) * 1000);
  private readonly minute = computed(() => Math.floor(this.second() / MINUTE) * MINUTE);

  /** Whether everything up to the horizon has been looked at. */
  readonly ready = computed(
    () => this.began() !== null && this.searched() >= this.minute() + HORIZON,
  );
  /** The approaches to come within six hours, the next one first. */
  readonly upcoming = computed(() =>
    this.found().filter((a) => a.time > this.second() && a.time <= this.second() + HORIZON),
  );

  readonly reports = computed(
    () => {
      const [now, began] = [this.second(), this.began() ?? 0];
      return this.found().flatMap((approach): readonly AlarmReport[] => {
        const severity = riskOf(approach);
        const raisedAt = Math.max(began, approach.time - HORIZON);
        if (severity === 'nominal' || raisedAt > now) return [];
        return [
          {
            id: approach.id,
            satellite: approach.satellite,
            point: MISS_DISTANCE,
            value: approach.distance,
            severity,
            detail: `${approach.object.name} passes at ${formatValue(MISS_DISTANCE, approach.distance)}, at ${formatMissionTime(approach.time)} UTC`,
            raisedAt,
            clearedAt: approach.time <= now ? approach.time : null,
            action: SHOW_APPROACH,
          },
        ];
      });
    },
    { equal: sameReports },
  );

  constructor() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const [clock, satellites] = [this.clock(), this.fleet()?.satellites()];
      const until = this.minute() + HORIZON;
      const searched = this.searched();
      if (!clock || !satellites?.length || (searched >= until && untracked(this.began) !== null)) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.search(satellites);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
    });
  }

  /** Looks at the next span. Spans start on whole half hours, whenever the watch began. */
  private search(satellites: readonly Satellite[]): void {
    let began = this.began();
    if (began === null) {
      began = this.second();
      this.began.set(began);
      this.searched.set(Math.floor(began / SPAN) * SPAN);
    }
    const from = this.searched();
    const to = from + SPAN;
    const objects = DEBRIS.map((object) => ({
      object,
      track: new Track(this.orbit(object.id), from, to),
    }));
    const found: Approach[] = [];
    for (const satellite of satellites) {
      const own = new Track(orbitOf(satellite), from, to);
      for (const { object, track } of objects) {
        for (const encounter of encounters(own, track, SCREENED)) {
          if (encounter.time <= began) continue;
          const id = `debris/${satellite.id}/${object.id}/${String(encounter.time)}`;
          found.push({ id, satellite, object, ...encounter });
        }
      }
    }
    if (found.length) {
      this.found.update((known) => [...known, ...found].sort((a, b) => a.time - b.time));
    }
    this.searched.set(to);
  }

  private orbit(id: string): Orbit {
    let orbit = this.orbits.get(id);
    if (!orbit) {
      const object = DEBRIS.find((o) => o.id === id);
      if (!object) throw new Error(`No object ${id}.`);
      orbit = new Orbit(object.elements);
      this.orbits.set(id, orbit);
    }
    return orbit;
  }
}
