import { Signal, signal } from '@angular/core';
import { Lookups } from '@meridian/core';
import { Node, property, propertySet } from '@meridian/nodes';
import {
  Alarm,
  ALARM_ACTIONS_FOLDER,
  conditionName,
  formatMissionTime,
  formatValue,
  Satellite,
  TelemetryChannel,
  TelemetrySource,
} from '@mc/model';

/** What the operator still has to know about an alarm, in a few words. */
export function alarmState(alarm: Alarm, now: number): string {
  const until = alarm.shelvedUntil();
  if (until !== null && until > now) return `Shelved until ${formatMissionTime(until).slice(11)}`;
  const cleared = alarm.clearedAt();
  const state = cleared === null ? 'Active' : `Cleared ${formatMissionTime(cleared).slice(11, 16)}`;
  return alarm.acknowledged() ? `${state}, acknowledged` : `${state}, new`;
}

/** The icon of an alarm's row. */
export function alarmIcon(alarm: Alarm): string {
  if (alarm.clearedAt() !== null) return 'mc-cleared';
  return alarm.severity() === 'alarm' ? 'mc-alarm' : 'mc-warning';
}

/**
 * A row of the Alarms view. Its lookup carries the alarm and the satellite, so selecting an
 * alarm moves the mission focus, and every view with it, to the satellite.
 */
export class AlarmNode extends Node {
  constructor(
    readonly alarm: Alarm,
    telemetry: Signal<TelemetrySource | null>,
  ) {
    const { satellite, point, report } = alarm;
    const time = (at: number | null) => (at === null ? '' : formatMissionTime(at).slice(11));
    super({
      name: alarm.id,
      displayName: `${satellite.name} · ${point.name}`,
      icon: signal<string | null>('mc-warning'),
      lookup: Lookups.keyed(
        [Alarm, alarm],
        [Satellite, satellite],
        // A chart has nothing to show of what is not in the telemetry.
        ...(report ? [] : [[TelemetryChannel, { satellite, point }] as const]),
      ),
      actions: [{ folder: ALARM_ACTIONS_FOLDER }],
      preferredAction: report ? (report.action ?? null) : 'mc.telemetry.openChart',
      propertySets: [
        propertySet('alarm', 'Alarm', [
          property({
            id: 'severity',
            displayName: 'Severity',
            value: () => conditionName(alarm.severity()),
          }),
          property({
            id: 'state',
            displayName: 'State',
            value: () => alarmState(alarm, telemetry()?.updated() ?? 0),
          }),
          property({
            id: 'value',
            displayName: 'Value',
            description: 'The value that set the severity.',
            value: () => formatValue(point, alarm.value()),
          }),
          property({
            id: 'now',
            displayName: 'Now',
            value: () =>
              report ? '' : formatValue(point, telemetry()?.value(satellite.id, point.id) ?? NaN),
          }),
          property({ id: 'raised', displayName: 'Raised', value: () => time(alarm.raisedAt) }),
          property({ id: 'cleared', displayName: 'Cleared', value: () => time(alarm.clearedAt()) }),
        ]),
      ],
    });
  }
}
