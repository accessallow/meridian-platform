import { inject, Injectable } from '@angular/core';
import {
  AttitudeState,
  ManoeuvreState,
  PowerState,
  RadioState,
  RecorderState,
  RecoveryState,
  SatelliteSystems,
} from '@mc/model';
import { CraftSystems } from './craft-systems';
import { SimulatedTelemetry } from './simulated-telemetry';

/** The systems of the simulated fleet: read from the same model as the telemetry. */
@Injectable()
export class SimulatedSystems implements SatelliteSystems {
  private readonly telemetry = inject(SimulatedTelemetry);

  recorder(satelliteId: string): RecorderState | null {
    return this.of(satelliteId)?.downlink.recorder() ?? null;
  }
  radio(satelliteId: string): RadioState | null {
    return this.of(satelliteId)?.downlink.radio() ?? null;
  }
  power(satelliteId: string): PowerState | null {
    return this.of(satelliteId)?.power.state() ?? null;
  }
  attitude(satelliteId: string): AttitudeState | null {
    return this.of(satelliteId)?.attitude.state() ?? null;
  }
  recovery(satelliteId: string): RecoveryState | null {
    return this.of(satelliteId)?.recovery.state() ?? null;
  }
  manoeuvre(satelliteId: string): ManoeuvreState | null {
    return this.of(satelliteId)?.manoeuvre.state() ?? null;
  }

  private of(satelliteId: string): CraftSystems | undefined {
    this.telemetry.updated();
    return this.telemetry.simulation.systems(satelliteId);
  }
}
