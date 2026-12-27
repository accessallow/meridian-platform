import { capability } from '@meridian/core';

/** How one recorded file stands. `'again'` has arrived damaged and is sent once more. */
export type FileState = 'waiting' | 'sending' | 'good' | 'again';

/** A file on a satellite's recorder. */
export interface RecordedFile {
  readonly id: string;
  /** What it shows. */
  readonly target: string;
  /** In megabytes. */
  readonly size: number;
  /** 1 goes first. */
  readonly priority: 1 | 2 | 3;
  readonly state: FileState;
  /** The part that has been sent, 0 to 1. */
  readonly sent: number;
}

/** The recorder and what is being sent from it. */
export interface RecorderState {
  /** In the order in which they are sent. */
  readonly files: readonly RecordedFile[];
  /** In megabytes. */
  readonly capacity: number;
  readonly sending: boolean;
  /** Whether files of priority 3 are sent as well. */
  readonly all: boolean;
  /** Transfer frames received and lost since the sending began. */
  readonly frames: number;
  readonly framesLost: number;
}

/** A term of the link budget, in decibels. */
export interface LinkTerm {
  readonly name: string;
  readonly value: number;
}

/** The radio link to the station in contact. */
export interface RadioState {
  /** Whether the satellite's antenna follows the station. */
  readonly pointed: boolean;
  /** How far the antenna still is from the station, in degrees. */
  readonly pointingError: number;
  /** Kilometres to the station, or `null` without contact. */
  readonly range: number | null;
  /** Kilometres per second; negative while they come closer. */
  readonly rangeRate: number;
  readonly terms: readonly LinkTerm[];
  /** Signal to noise per bit, received and needed, in decibels. */
  readonly received: number;
  readonly needed: number;
  /** Megabits per second. */
  readonly rate: number;
}

/** A battery cell. */
export interface CellState {
  readonly voltage: number;
  readonly temperature: number;
}

/** Something that draws power. */
export interface LoadState {
  readonly name: string;
  readonly power: number;
}

/** A part of the satellite with a temperature of its own. */
export interface ZoneState {
  readonly name: string;
  readonly temperature: number;
  /** At the end of the next shadow. */
  readonly forecast: number;
  readonly lowest: number;
  readonly heater: number;
}

/** A group of loads that is switched off at a certain charge. */
export interface SheddingLevel {
  readonly level: number;
  readonly loads: string;
  readonly saves: number;
  /** In per cent of charge. */
  readonly below: number;
  readonly off: boolean;
}

/** The charge at one time to come. */
export interface ChargeForecast {
  readonly time: number;
  /** In per cent, if everything stays as it is now. */
  readonly charge: number;
  /** In per cent, if the payload worked and the battery were not heated beforehand. */
  readonly without: number;
  readonly sunlit: boolean;
}

/** Power and heat. */
export interface PowerState {
  /** Three strings of eight. */
  readonly cells: readonly (readonly CellState[])[];
  /** The part of its power that each string of the solar array gives, 0 to 1. */
  readonly array: readonly number[];
  readonly loads: readonly LoadState[];
  readonly zones: readonly ZoneState[];
  readonly shedding: readonly SheddingLevel[];
  readonly forecast: readonly ChargeForecast[];
  /** Lowest charge in each of the last shadows, oldest first. */
  readonly history: readonly { readonly time: number; readonly lowest: number }[];
  readonly preheating: boolean;
}

/** One reaction wheel. */
export interface WheelState {
  readonly speed: number;
  /** Where the slowing plan wants it, or `null` without a plan. */
  readonly target: number | null;
  /** Its speed when the slowing began. */
  readonly started: number;
  readonly current: number;
  readonly torque: number;
  readonly temperature: number;
}

/** A sensor of the attitude control, and how much its word counts. */
export interface SensorState {
  readonly name: string;
  readonly state: 'used' | 'spare' | 'blinded' | 'excluded' | 'off';
  /** Seconds since its last value. */
  readonly age: number;
  readonly weight: number;
}

/** Around one axis: degrees and degrees per second. */
export interface AxisState {
  readonly name: string;
  readonly angle: number;
  readonly target: number;
  readonly rate: number;
}

/** Attitude and the wheels that hold it. */
export interface AttitudeState {
  readonly axes: readonly AxisState[];
  readonly wheels: readonly WheelState[];
  readonly coilsOn: boolean;
  readonly slowing: boolean;
  /** Magnetic moment of the three coils, in A·m². */
  readonly coils: readonly number[];
  /** The Earth's magnetic field along the three axes, in microtesla. */
  readonly field: readonly number[];
  readonly sensors: readonly SensorState[];
  /** What turns the satellite from outside, in micronewton metres. */
  readonly torques: readonly { readonly name: string; readonly value: number }[];
}

/** Whether a unit works. `'starting'` is on its way. */
export type UnitCondition = 'working' | 'starting' | 'standby' | 'off';

/** A unit of the satellite, and the units it cannot work without. */
export interface UnitState {
  readonly id: string;
  readonly name: string;
  readonly condition: UnitCondition;
  readonly detail: string;
  readonly needs: readonly string[];
}

/** A line of the satellite's event memory. */
export interface SatelliteEvent {
  readonly time: number;
  readonly kind: 'event' | 'alarm';
  readonly text: string;
}

/** A setting on board, as it should be and as it is. */
export interface SettingState {
  readonly name: string;
  readonly wanted: string;
  readonly actual: string;
}

/** The computer, its units and how it protected itself. */
export interface RecoveryState {
  readonly units: readonly UnitState[];
  /** What it wrote down, once it has been read. Oldest first. */
  readonly events: readonly SatelliteEvent[];
  readonly settings: readonly SettingState[];
  /** When it went into safe mode, or `null`. */
  readonly safeSince: number | null;
  /** Restarts on each of the last 90 days, oldest first. */
  readonly restarts: readonly number[];
  /** Around the fault: seconds from it, the pointing error and the current of the sun sensor. */
  readonly fault: readonly {
    readonly time: number;
    readonly error: number;
    readonly current: number;
  }[];
  readonly memoryUsed: number;
  readonly errorsFixed: number;
}

/** A burn that could be made. */
export interface BurnOption {
  readonly id: string;
  /** Metres per second along the track. */
  readonly speed: number;
  /** Where the satellite passes the object: along the track and radial, in kilometres. */
  readonly along: number;
  readonly radial: number;
  /** In kilograms. */
  readonly fuel: number;
  readonly risk: number;
  /** Kilometres to the next other object within a week. */
  readonly next: number;
  readonly recommended: boolean;
}

/** The stage of a burn. */
export type BurnStage = 'none' | 'loaded' | 'armed' | 'burning' | 'done';

/** A close approach, and what is done about it. */
export interface ManoeuvreState {
  readonly object: string;
  /** Mission time of the closest approach. */
  readonly approach: number;
  readonly options: readonly BurnOption[];
  /** The option in the computer, or `null`. */
  readonly chosen: BurnOption | null;
  /** Where the satellite passes the object as things are, in kilometres. */
  readonly along: number;
  readonly radial: number;
  readonly risk: number;
  /** How well both orbits are known: one standard deviation, in kilometres. */
  readonly spread: { readonly along: number; readonly radial: number };
  readonly stage: BurnStage;
  /** Mission time of ignition, or `null` before a burn is loaded. */
  readonly ignition: number | null;
  /** How long the burn takes, in seconds. */
  readonly duration: number;
  readonly gained: number;
  /** Temperatures of the four thrusters, in °C. */
  readonly thrusters: readonly number[];
  readonly heating: boolean;
  /** Whether it is turned for the burn. */
  readonly turned: boolean;
  /** In kilograms and bar. */
  readonly fuel: number;
  readonly pressure: number;
}

/**
 * The satellites in more detail than single values can say: files, cells, wheels, units and burns.
 * Every method is reactive and gives the state now, or `null` for what a satellite does not have.
 */
export interface SatelliteSystems {
  recorder(satelliteId: string): RecorderState | null;
  radio(satelliteId: string): RadioState | null;
  power(satelliteId: string): PowerState | null;
  attitude(satelliteId: string): AttitudeState | null;
  recovery(satelliteId: string): RecoveryState | null;
  /** `null` while nothing comes close. */
  manoeuvre(satelliteId: string): ManoeuvreState | null;
}

/** Lookup key of the satellites' systems. */
export const SatelliteSystems = capability<SatelliteSystems>('mc.SatelliteSystems');

/** A situation to practise a procedure on. */
export interface Exercise {
  readonly id: string;
  readonly name: string;
  /** What will have happened. */
  readonly description: string;
  readonly satelliteId: string;
  /** The title of the procedure that deals with it. */
  readonly procedure: string;
}

/** Situations that only a simulation can bring about. */
export interface Exercises {
  readonly all: readonly Exercise[];
  /** Whether it has been brought about. Reactive. */
  started(exerciseId: string): boolean;
  start(exerciseId: string): void;
}

/** Lookup key of the exercises. */
export const Exercises = capability<Exercises>('mc.Exercises');
