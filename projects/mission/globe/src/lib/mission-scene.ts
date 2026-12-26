import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { ViewContext } from '@meridian/windows';
import {
  AlarmLog,
  CommandLink,
  Condition,
  conditionName,
  Fleet,
  formatValue,
  GroundStation,
  MissionClock,
  MissionFocus,
  Satellite,
  TelemetrySource,
} from '@mc/model';

/** Asks the globe to turn towards the satellite in focus. */
@Injectable()
export class GlobeRequests {
  private readonly count = signal(0);
  /** Changes with every request. */
  readonly centre = this.count.asReadonly();

  requestCentre(): void {
    this.count.update((n) => n + 1);
  }
}

/** How a satellite is doing. */
export interface SatelliteStatus {
  readonly satellite: Satellite;
  readonly condition: Condition;
  /** What is wrong: the value for the satellite in focus, a word for the others. */
  readonly note: string;
  /** The station in contact with it, or `null`. */
  readonly station: GroundStation | null;
}

const sameStatus = (a: readonly SatelliteStatus[], b: readonly SatelliteStatus[]) =>
  a.length === b.length &&
  a.every((one, i) => {
    const other = b[i];
    return (
      one.satellite === other?.satellite &&
      one.condition === other.condition &&
      one.note === other.note &&
      one.station === other.station
    );
  });

/** What the globe and the map have in common: the fleet, the time and the satellite in focus. */
@Injectable()
export class MissionScene {
  private readonly view = inject(ViewContext);
  private readonly fleet = lookupSignal(Fleet);
  private readonly focus = lookupSignal(MissionFocus);
  private readonly alarms = lookupSignal(AlarmLog);
  private readonly telemetry = lookupSignal(TelemetrySource);
  private readonly link = lookupSignal(CommandLink);
  readonly clock = lookupSignal(MissionClock);
  readonly satellites = computed(() => this.fleet()?.satellites() ?? []);
  readonly stations = computed(() => this.fleet()?.stations() ?? []);
  readonly focused = computed(() => this.focus()?.satellite() ?? null);
  readonly status = computed<readonly SatelliteStatus[]>(
    () =>
      this.satellites().map((satellite) => {
        const condition = this.alarms()?.condition(satellite.id) ?? 'nominal';
        const station = this.link()?.contact(satellite.id) ?? null;
        return { satellite, condition, station, note: this.note(satellite, condition) };
      }),
    { equal: sameStatus },
  );
  /** Whether anybody can see the view. */
  readonly showing = this.view.showing;

  constructor() {
    // The satellite in focus is this view's context, so Properties and the actions follow it.
    effect(() => {
      this.focus()?.node();
      untracked(() => {
        this.publish();
      });
    });
  }

  select(satellite: Satellite): void {
    this.focus()?.select(satellite);
    // At once, not in the effect: activating the view before that would select the old satellite.
    this.publish();
  }

  /** Selects by id, for a `<select>` element. */
  selectId(id: string): void {
    const satellite = untracked(this.satellites).find((s) => s.id === id);
    if (satellite) this.select(satellite);
  }

  private note(satellite: Satellite, condition: Condition): string {
    if (condition === 'nominal') return '';
    const alarm = this.alarms()
      ?.all()
      .find(
        (a) =>
          a.satellite.id === satellite.id && a.clearedAt() === null && a.severity() === condition,
      );
    if (!alarm || satellite !== this.focused()) return conditionName(condition);
    const { point, report } = alarm;
    const value = report?.value ?? this.telemetry()?.value(satellite.id, point.id) ?? Number.NaN;
    return `${point.name} ${formatValue(point, value)}`;
  }

  private publish(): void {
    const node = this.focus()?.node();
    this.view.activatedNodes.set(node ? [node] : []);
  }
}
