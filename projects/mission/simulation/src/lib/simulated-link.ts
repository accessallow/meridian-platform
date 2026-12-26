import { inject, Injectable } from '@angular/core';
import { Command, CommandLink, CommandReply, GroundStation } from '@mc/model';
import { SimulatedTelemetry } from './simulated-telemetry';
import { COMMANDS } from './spacecraft';

/** The command link of the simulated fleet: commands change the same model the telemetry is from. */
@Injectable()
export class SimulatedLink implements CommandLink {
  private readonly telemetry = inject(SimulatedTelemetry);
  readonly commands: readonly Command[] = COMMANDS;

  contact(satelliteId: string): GroundStation | null {
    this.telemetry.updated();
    return this.telemetry.simulation.contact(satelliteId);
  }

  send(satelliteId: string, commandId: string): Promise<CommandReply> {
    return this.telemetry.simulation.send(satelliteId, commandId);
  }
}
