import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { DefaultLookup, lookupSignal } from '@meridian/core';
import { MissionClock, TelemetrySamples, TelemetrySource } from '@mc/model';
import { FleetSimulation } from './fleet-simulation';
import { SimulationSettings } from './simulation-settings';
import { TELEMETRY_POINTS } from './telemetry-points';

/**
 * The telemetry of the simulated fleet. The samples live outside the signals; one signal says
 * that there are new ones, so a value that nobody shows costs nothing.
 */
@Injectable()
export class SimulatedTelemetry implements TelemetrySource {
  /** The model behind it, which the command link changes. */
  readonly simulation = new FleetSimulation();
  private readonly newest = signal(this.simulation.now);
  private readonly settings = inject(SimulationSettings);
  readonly points = TELEMETRY_POINTS.map((point) => this.settings.apply(point));
  readonly updated = this.newest.asReadonly();

  constructor() {
    const clock = lookupSignal(MissionClock, inject(DefaultLookup));
    effect(() => {
      const time = clock()?.time();
      if (time === undefined || !this.simulation.advanceTo(time)) return;
      untracked(() => {
        this.newest.set(this.simulation.now);
      });
    });
  }

  value(satelliteId: string, pointId: string): number {
    this.newest();
    return this.simulation.latest(satelliteId, pointId);
  }

  samples(satelliteId: string, pointId: string, after: number, until: number): TelemetrySamples {
    return this.simulation.samples(satelliteId, pointId, after, until);
  }
}
