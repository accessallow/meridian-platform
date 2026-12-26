import { Signal } from '@angular/core';
import { capability } from '@meridian/core';
import { Satellite } from './model';
import { Condition, TelemetryPoint } from './telemetry';

/** How serious an alarm is. */
export type Severity = Exclude<Condition, 'nominal'>;

/** A telemetry point that left its limits: from that moment until it is dealt with. */
export interface Alarm {
  readonly id: string;
  readonly satellite: Satellite;
  readonly point: TelemetryPoint;
  /** Mission time of the first sample beyond a limit. */
  readonly raisedAt: number;
  /** The worst it has been. An alarm that gets worse needs to be acknowledged again. */
  readonly severity: Signal<Severity>;
  /** The value that set the severity. */
  readonly value: Signal<number>;
  /** When the value returned within its limits, or `null` while it has not. */
  readonly clearedAt: Signal<number | null>;
  readonly acknowledged: Signal<boolean>;
  /** Until when it is set aside, or `null`. */
  readonly shelvedUntil: Signal<number | null>;
}

/** Lookup key of alarms: rows of the Alarms view carry them. */
export const Alarm = capability<Alarm>('mc.Alarm');

/** Every alarm of the shift, and what the operator does about them. */
export interface AlarmLog {
  /** All alarms, newest first. */
  readonly all: Signal<readonly Alarm[]>;
  /** The alarms to deal with: not over and acknowledged, and not shelved. */
  readonly open: Signal<readonly Alarm[]>;
  /** The worst condition of a satellite now. Reactive. */
  condition(satelliteId: string): Condition;
  acknowledge(alarm: Alarm): void;
  /** Shows an alarm to the operator, where alarms are listed. */
  show(alarm: Alarm): void;
  /** Sets an alarm aside for some minutes of mission time, or takes it back with 0. */
  shelve(alarm: Alarm, minutes: number): void;
}

/** Lookup key of the alarm log. */
export const AlarmLog = capability<AlarmLog>('mc.AlarmLog');

/** The folder of actions in an alarm's context menu. */
export const ALARM_ACTIONS_FOLDER = 'Mission/Alarm/Actions';
