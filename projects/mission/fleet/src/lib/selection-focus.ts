import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, GlobalContext, lookupSignal } from '@meridian/core';
import { AlarmLog, Fleet, MissionClock, MissionFocus, Satellite, TelemetrySource } from '@mc/model';
import { SatelliteNode } from './fleet-nodes';

/**
 * The mission focus: the last satellite in the global context, and the first of the fleet until
 * there has been one. Selecting nothing, or something else, keeps it, so the globe does not lose
 * its satellite when the operator reads a log.
 */
@Injectable()
export class SelectionFocus implements MissionFocus {
  private readonly chosen = signal<Satellite | null>(null);
  private readonly fleet = lookupSignal(Fleet, inject(DefaultLookup));
  private readonly clock = lookupSignal(MissionClock, inject(DefaultLookup));
  private readonly telemetry = lookupSignal(TelemetrySource, inject(DefaultLookup));
  private readonly alarms = lookupSignal(AlarmLog, inject(DefaultLookup));

  readonly satellite = computed(() => this.chosen() ?? this.fleet()?.satellites()[0] ?? null);
  readonly node = computed(() => {
    const satellite = this.satellite();
    const clock = this.clock();
    if (!satellite || !clock) return null;
    const sources = { clock, telemetry: this.telemetry(), alarms: this.alarms() };
    return untracked(() => new SatelliteNode(satellite, sources));
  });

  constructor() {
    const selected = lookupSignal(Satellite, inject(GlobalContext).lookup);
    effect(() => {
      const satellite = selected();
      if (satellite) {
        untracked(() => {
          this.chosen.set(satellite);
        });
      }
    });
  }

  select(satellite: Satellite): void {
    this.chosen.set(satellite);
  }
}
