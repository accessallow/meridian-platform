import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { coreModule, defineModule, LookupKey, service } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { ViewContext } from '@meridian/windows';
import {
  Alarm,
  AlarmLog,
  CommandLink,
  Condition,
  Fleet,
  GroundStation,
  MissionFocus,
  Satellite,
  TelemetrySource,
} from '@mc/model';
import { MissionScene } from './mission-scene';

const satellites = ['a', 'b'].map((id) => ({ id, name: id }) as Satellite);
const STATION = { id: 's', name: 'Station' } as GroundStation;
const condition = signal<Condition>('nominal');
const contact = signal<GroundStation | null>(null);
const charge = signal(45.14);

const provided = <T>(id: string, token: LookupKey<T>, value: Partial<T>) =>
  service<T>({ id, token, useValue: value as T });

async function boot() {
  const point = { id: 'charge', name: 'Battery', unit: '%', decimals: 1 };
  const alarms = satellites.map(
    (satellite) =>
      ({
        satellite,
        point,
        report: null,
        clearedAt: () => null,
        severity: () => 'alarm',
      }) as unknown as Alarm,
  );
  const mission = defineModule({
    id: 'test.mission',
    displayName: 'Mission',
    version: '1.0.0',
    services: [
      provided('fleet', Fleet, { satellites: signal(satellites), stations: signal([STATION]) }),
      provided('focus', MissionFocus, {
        satellite: signal(satellites[0] ?? null),
        node: signal(null),
      }),
      provided('alarms', AlarmLog, { all: signal(alarms), condition: () => condition() }),
      provided('telemetry', TelemetrySource, { value: () => charge() }),
      provided('link', CommandLink, { contact: (id: string) => (id === 'a' ? contact() : null) }),
    ],
  });
  const view = { showing: signal(true), activatedNodes: signal([]) };
  await createTestPlatform({
    modules: [coreModule, mission],
    providers: [MissionScene, { provide: ViewContext, useValue: view }],
  });
  return TestBed.inject(MissionScene);
}

describe('MissionScene.status', () => {
  it('follows the alarms and the contacts', async () => {
    const scene = await boot();
    const quiet = scene.status();
    expect(quiet.map((s) => [s.condition, s.note, s.station])).toEqual([
      ['nominal', '', null],
      ['nominal', '', null],
    ]);
    condition.set('alarm');
    contact.set(STATION);
    // The value for the satellite in focus, a word for the other.
    expect(scene.status().map((s) => [s.note, s.station?.name])).toEqual([
      ['Battery 45.1 %', 'Station'],
      ['Alarm', undefined],
    ]);
  });

  it('is the same object while nothing that is shown has changed', async () => {
    const scene = await boot();
    condition.set('alarm');
    const before = scene.status();
    charge.set(45.12);
    expect(scene.status()).toBe(before);
    charge.set(44.9);
    expect(scene.status()[0]?.note).toBe('Battery 44.9 %');
  });
});
