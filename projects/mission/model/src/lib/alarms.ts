import { Signal } from '@angular/core';
import { capability } from '@meridian/core';
import { Satellite } from './model';
import { Condition, TelemetryPoint } from './telemetry';

/** How serious an alarm is. */
export type Severity = Exclude<Condition, 'nominal'>;

/**
 * Something that needs the operator's attention and that is not in the telemetry. The alarm log
 * makes an alarm of it, with everything that comes with one.
 */
export interface AlarmReport {
  /** Unique among the reports of every source, and the same as long as it is about the same thing. */
  readonly id: string;
  readonly satellite: Satellite;
  /** What {@link value} is: its name, its unit and its limits. */
  readonly point: TelemetryPoint;
  readonly value: number;
  readonly severity: Severity;
  /** What the notification says, instead of the value and when it was seen. */
  readonly detail?: string;
  /** Mission time since when it is known. */
  readonly raisedAt: number;
  /** Mission time at which it was over, or `null`. */
  readonly clearedAt: number | null;
  /** The id of the action that shows what it is about. It gets the {@link Alarm} as its context. */
  readonly action?: string;
}

/**
 * Raises alarms beside the telemetry. Any module may contribute one, a plugin too: the alarm log
 * follows all of them. When a source is gone, so are its alarms.
 */
export interface AlarmSource {
  /** The reports of this shift, those that are over included. */
  readonly reports: Signal<readonly AlarmReport[]>;
}

/** Lookup key of the alarm sources. */
export const AlarmSource = capability<AlarmSource>('mc.AlarmSource');

/** A value beyond its limits: from that moment until it is dealt with. */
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
  /** The report it comes from, or `null` for an alarm from the telemetry. */
  readonly report: AlarmReport | null;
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
