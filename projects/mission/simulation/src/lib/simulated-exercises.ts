import { inject, Injectable } from '@angular/core';
import { Exercise, Exercises } from '@mc/model';
import { EXERCISES } from './exercises';
import { SimulatedTelemetry } from './simulated-telemetry';

/** The exercises of the simulated fleet. */
@Injectable()
export class SimulatedExercises implements Exercises {
  private readonly telemetry = inject(SimulatedTelemetry);
  readonly all: readonly Exercise[] = EXERCISES;

  started(exerciseId: string): boolean {
    this.telemetry.updated();
    return this.telemetry.simulation.hasBegun(exerciseId);
  }

  start(exerciseId: string): void {
    const exercise = this.all.find((e) => e.id === exerciseId);
    if (exercise) this.telemetry.simulation.begin(exercise);
  }
}
