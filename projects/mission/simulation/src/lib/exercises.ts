import { Exercise } from '@mc/model';
import { CraftSystems } from './craft-systems';

/** An exercise with what it does to the satellite. */
export interface SimulatedExercise extends Exercise {
  readonly apply: (systems: CraftSystems, time: number) => void;
}

/** One for each operating screen. The shift stays quiet until the operator asks for one. */
export const EXERCISES: readonly SimulatedExercise[] = [
  {
    id: 'full-recorder',
    name: 'A full recorder',
    description: 'Heron 1 has missed its last contacts. 60 images wait to be sent.',
    satelliteId: 'heron-1',
    procedure: 'Image downlink',
    apply: ({ downlink }) => {
      downlink.fill();
    },
  },
  {
    id: 'safe-mode',
    name: 'A satellite in safe mode',
    description: 'A sun sensor of Kestrel 3 fails. Two minutes later it protects itself.',
    satelliteId: 'kestrel-3',
    procedure: 'Safe mode recovery',
    apply: ({ recovery }, time) => {
      recovery.break(time);
    },
  },
  {
    id: 'weak-battery',
    name: 'A weak battery before the shadow',
    description: 'The battery of Petrel 1 has aged and is cold. The next shadow would empty it.',
    satelliteId: 'petrel-1',
    procedure: 'Eclipse preparation',
    apply: ({ power }) => {
      power.age();
    },
  },
  {
    id: 'fast-wheels',
    name: 'Wheels near their limit',
    description: 'Sunlight on one side has driven the wheels of Kestrel 2 to over 5,000 rpm.',
    satelliteId: 'kestrel-2',
    procedure: 'Wheel desaturation',
    apply: ({ attitude }) => {
      attitude.load();
    },
  },
  {
    id: 'debris',
    name: 'Debris on a collision course',
    description: 'In nine hours a fragment will pass Heron 2 at less than a kilometre.',
    satelliteId: 'heron-2',
    procedure: 'Debris avoidance',
    apply: ({ manoeuvre }, time) => {
      manoeuvre.threaten(time);
    },
  },
];
