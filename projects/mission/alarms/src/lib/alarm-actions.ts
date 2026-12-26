import { inject } from '@angular/core';
import { defineAction } from '@meridian/actions';
import { DefaultLookup } from '@meridian/core';
import { Alarm, ALARM_ACTIONS_FOLDER, AlarmLog } from '@mc/model';

const log = () => inject(DefaultLookup).lookup(AlarmLog);
const SHELVE_MINUTES = [10, 30, 90] as const;

/** Acknowledge: the operator has seen the selected alarms. */
export const acknowledgeAction = defineAction<Alarm>({
  id: 'mc.alarms.acknowledge',
  category: 'Mission',
  displayName: '&Acknowledge',
  icon: 'check',
  keybinding: 'Ctrl+Shift+K',
  context: { key: Alarm, cardinality: 'many' },
  references: [
    { path: 'Menu/Mission', position: 400 },
    { path: ALARM_ACTIONS_FOLDER, position: 100 },
  ],
  enabledWhen: (alarms) => alarms.some((a) => !a.acknowledged()),
  perform: (alarms) => {
    const target = log();
    for (const alarm of alarms) target?.acknowledge(alarm);
  },
});

/** Acknowledge All. */
export const acknowledgeAllAction = defineAction({
  id: 'mc.alarms.acknowledgeAll',
  category: 'Mission',
  displayName: 'Acknowledge A&ll Alarms',
  references: [{ path: 'Menu/Mission', position: 410 }],
  perform: () => {
    const target = log();
    for (const alarm of target?.open() ?? []) target?.acknowledge(alarm);
  },
});

/** Shelve: set the selected alarms aside for a while. */
export const shelveAction = defineAction<Alarm>({
  id: 'mc.alarms.shelve',
  category: 'Mission',
  displayName: '&Shelve',
  context: { key: Alarm, cardinality: 'many' },
  references: [{ path: ALARM_ACTIONS_FOLDER, position: 110 }],
  menuItems: (alarms) => {
    const target = log();
    const shelve = (minutes: number) => () => {
      for (const alarm of alarms) target?.shelve(alarm, minutes);
    };
    return [
      ...SHELVE_MINUTES.map((minutes) => ({
        id: String(minutes),
        label: `For ${String(minutes)} minutes`,
        run: shelve(minutes),
      })),
      {
        id: 'back',
        label: 'Take back',
        separatorBefore: true,
        disabled: alarms.every((a) => a.shelvedUntil() === null),
        run: shelve(0),
      },
    ];
  },
  perform: () => undefined,
});
