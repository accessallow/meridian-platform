import { ApplicationRef, createComponent, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import {
  coreModule,
  DefaultLookup,
  defineModule,
  GlobalContext,
  ModuleManager,
  service,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { notificationsModule, NotificationService } from '@meridian/notifications';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import {
  Alarm,
  AlarmLog,
  AlarmReport,
  AlarmSource,
  Fleet,
  missionModelModule,
  Satellite,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import packageJson from '../../package.json';
import { acknowledgeAction, shelveAction } from './alarm-actions';
import { AlarmBadge } from './alarm-badge';
import { alarmsModule } from './alarms-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

const START = Date.parse('2027-01-15T06:00:00Z');
const satellites = ['one', 'two'].map((id) => ({
  id,
  name: `Sat ${id}`,
})) as unknown as Satellite[];
const points: TelemetryPoint[] = [
  {
    id: 'charge',
    name: 'Charge',
    subsystem: 'Power',
    unit: '%',
    decimals: 0,
    limits: { alarmLow: 40, warningLow: 60 },
  },
  { id: 'free', name: 'Free', subsystem: 'Power', unit: '', decimals: 0 },
];

/** Telemetry that a test writes, one sample a second. */
class ScriptedTelemetry implements TelemetrySource {
  readonly points = points;
  readonly updated = signal(START);
  private readonly values = new Map<string, number[]>();

  /** Adds samples of `charge` to a satellite; every other point stays at 80. */
  send(satelliteId: string, ...charge: number[]): void {
    for (const s of satellites) {
      const row = this.values.get(s.id) ?? [];
      this.values.set(s.id, row);
      for (const value of charge) row.push(s.id === satelliteId ? value : 80);
    }
    this.updated.update((t) => t + charge.length * 1000);
    TestBed.tick();
  }

  value(satelliteId: string): number {
    this.updated();
    return this.values.get(satelliteId)?.at(-1) ?? NaN;
  }

  samples(satelliteId: string, _: string, after: number, until: number) {
    const all = (this.values.get(satelliteId) ?? []).map((v, i) => [START + (i + 1) * 1000, v]);
    const read = all.filter(([t = 0]) => t > after && t <= until);
    return {
      times: Float64Array.from(read, ([t = 0]) => t),
      values: Float32Array.from(read, ([, v = 0]) => v),
    };
  }
}

const GOOD = Array<number>(10).fill(80);

async function boot() {
  const telemetry = new ScriptedTelemetry();
  const fleet: Fleet = {
    operator: 'Test',
    satellites: signal(satellites),
    stations: signal([]),
  };
  const scripted = defineModule({
    id: 'test.telemetry',
    displayName: 'Scripted telemetry',
    version: '1.0.0',
    services: [
      service({ id: 'test.telemetry', token: TelemetrySource, useValue: telemetry }),
      service({ id: 'test.fleet', token: Fleet, useValue: fleet }),
    ],
  });
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      nodesModule,
      windowsModule,
      dialogsModule,
      explorerModule,
      notificationsModule,
      missionModelModule,
      scripted,
      alarmsModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const log = TestBed.inject(DefaultLookup).lookup(AlarmLog);
  if (!log) throw new Error('no alarm log');
  TestBed.tick();
  const newest = () => {
    const alarm = log.all()[0];
    if (!alarm) throw new Error('no alarm');
    return alarm;
  };
  return { log, newest, notes: TestBed.inject(NotificationService).notifications, telemetry };
}

async function render() {
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  await windows.open('mc.alarmsView');
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await fixture.whenStable();
      check();
    }, PATIENT);
  await until(() => {
    expect(host.querySelector('mc-alarms-view')).not.toBeNull();
  });
  const rows = () =>
    [...host.querySelectorAll<HTMLElement>('mc-alarms-view [role="row"][data-node]')].map((r) =>
      [...r.querySelectorAll('[role="gridcell"], [role="rowheader"]')].map((c) =>
        c.textContent.trim(),
      ),
    );
  return { host, rows, until };
}

describe('alarmsModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(alarmsModule, packageJson);
  });

  it('raises an alarm at the time of the sample, however the samples arrive', async () => {
    const steps = [80, 59, 58, 57, 39, 38, 37];
    const seen: unknown[] = [];
    for (const portions of [[steps], steps.map((s) => [s])]) {
      TestBed.resetTestingModule();
      const { log, newest, telemetry } = await boot();
      for (const portion of portions) telemetry.send('two', ...portion);
      expect(log.all()).toHaveLength(1);
      const { satellite, point, raisedAt } = newest();
      seen.push([satellite.id, point.id, raisedAt, newest().severity(), newest().value()]);
      expect(log.condition('two')).toBe('alarm');
      expect(log.condition('one')).toBe('nominal');
    }
    expect(seen[0]).toEqual(['two', 'charge', START + 2000, 'alarm', 37]);
    expect(seen[1]).toEqual(seen[0]);
  });

  it('notifies, and again when it gets worse, which needs a new acknowledgement', async () => {
    const { log, newest, notes, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    log.acknowledge(newest());
    expect(newest().acknowledged()).toBe(true);
    telemetry.send('one', 30, 30, 30);
    expect(newest().acknowledged()).toBe(false);
    expect(notes().map((n) => [n.title, n.detail, n.category])).toEqual([
      ['Sat one: Charge alarm', '30 % at 2027-01-15 06:00:04 UTC', 'error'],
      ['Sat one: Charge warning', '50 % at 2027-01-15 06:00:01 UTC', 'warning'],
    ]);
  });

  it('keeps an alarm open until it is both over and acknowledged', async () => {
    const { log, newest, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    expect(log.condition('one')).toBe('warning');
    telemetry.send('one', ...GOOD);
    expect(newest().clearedAt()).toBe(START + 4000);
    expect(log.condition('one')).toBe('nominal');
    expect(log.open()).toHaveLength(1);
    log.acknowledge(newest());
    expect(log.open()).toEqual([]);
    telemetry.send('one', 50, 50, 50);
    expect(log.all()).toHaveLength(2);
    expect(log.open()).toHaveLength(1);
  });

  it('sets an alarm aside for a while, without notifications', async () => {
    const { log, newest, notes, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    log.shelve(newest(), 10);
    expect(log.open()).toEqual([]);
    telemetry.send('one', 30, 30, 30);
    expect(notes()).toHaveLength(1);
    telemetry.send('one', ...Array<number>(600).fill(30));
    expect(log.open()).toHaveLength(1);
    log.shelve(newest(), 10);
    log.shelve(newest(), 0);
    expect(log.open()).toHaveLength(1);
  });

  it('counts the open alarms in the status bar', async () => {
    const { telemetry } = await boot();
    const environmentInjector = TestBed.inject(ModuleManager).injectorFor({
      contributors: ['mc.alarms'],
    });
    const fixture = createComponent(AlarmBadge, { environmentInjector });
    TestBed.inject(ApplicationRef).attachView(fixture.hostView);
    const host = fixture.location.nativeElement as HTMLElement;
    const text = async () => {
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();
      return host.textContent.trim();
    };
    expect(await text()).toBe('No open alarms');
    telemetry.send('one', 50, 50, 50);
    expect(await text()).toBe('1 warning');
    telemetry.send('two', 30, 30, 30);
    telemetry.send('one', 50, 50, 50);
    expect(await text()).toBe('1 alarm, 1 warning');
    const open = vi.spyOn(TestBed.inject(WindowManager), 'open').mockResolvedValue(null);
    host.querySelector('button')?.click();
    expect(open).toHaveBeenCalledWith('mc.alarmsView');
  });

  it('lists the alarms, and puts the mission on the satellite of the selected one', async () => {
    const { notes, telemetry } = await boot();
    const { host, rows, until } = await render();
    expect(host.querySelector('mc-alarms-view p')?.textContent).toBe('No open alarms.');
    telemetry.send('two', 30, 30, 30);
    await until(() => {
      expect(rows()).toEqual([
        ['Sat two · Charge', 'Alarm', 'Active, new', '30 %', '30 %', '06:00:01'],
      ]);
    });
    void notes()[0]?.actions[0]?.perform();
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Satellite)?.id).toBe('two');
    });

    await TestBed.inject(ActionService).perform('mc.alarms.acknowledge');
    await until(() => {
      expect(rows()[0]?.[2]).toBe('Active, acknowledged');
    });
    expect(TestBed.inject(ActionService).state(acknowledgeAction).enabled()).toBe(false);
    telemetry.send('two', ...GOOD);
    await until(() => {
      expect(rows()).toEqual([]);
    });
    const select = host.querySelector<HTMLSelectElement>('mc-alarms-view select');
    if (!select) throw new Error('no select');
    select.value = 'all';
    select.dispatchEvent(new Event('change'));
    await until(() => {
      expect(rows()[0]?.[2]).toBe('Cleared 06:00, acknowledged');
    });
  });

  it('acknowledges all at once, and offers how long to shelve', async () => {
    const { log, newest, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    telemetry.send('two', 50, 50, 50);
    await TestBed.inject(ActionService).perform('mc.alarms.acknowledgeAll');
    expect(log.all().every((a) => a.acknowledged())).toBe(true);
    const items = () =>
      TestBed.runInInjectionContext(() => shelveAction.menuItems?.([newest()]) ?? []);
    expect(items().map((i) => [i.label, i.disabled ?? false])).toEqual([
      ['For 10 minutes', false],
      ['For 30 minutes', false],
      ['For 90 minutes', false],
      ['Take back', true],
    ]);
    void items()[1]?.run();
    expect(newest().shelvedUntil()).toBe(telemetry.updated() + 30 * 60_000);
    expect(items()[3]?.disabled).toBe(false);
    void items()[3]?.run();
    expect(newest().shelvedUntil()).toBeNull();
  });

  it('shows an alarm that another module asks for', async () => {
    const { log, newest, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    const { until } = await render();
    log.show(newest());
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Alarm)).toBe(newest());
    });
  });

  it('follows the reports of another module, and forgets them when it is gone', async () => {
    const { log, newest, notes, telemetry } = await boot();
    telemetry.send('one', 50, 50, 50);
    const report: AlarmReport = {
      id: 'debris/1',
      satellite: { id: 'two', name: 'Sat two' } as Satellite,
      point: { id: 'miss', name: 'Approach', subsystem: 'Orbit', unit: 'km', decimals: 1 },
      value: 3,
      severity: 'warning',
      raisedAt: START + 5000,
      clearedAt: null,
      action: 'test.show',
    };
    const reports = signal<readonly AlarmReport[]>([report]);
    const modules = TestBed.inject(ModuleManager);
    modules.install(
      defineModule({
        id: 'test.source',
        displayName: 'Source',
        version: '1.0.0',
        services: [service({ id: 'test.source', token: AlarmSource, useValue: { reports } })],
      }),
    );
    await modules.enable('test.source');
    TestBed.tick();
    expect(log.all()).toHaveLength(2);
    expect(newest().report).toBe(report);
    expect(log.condition('two')).toBe('warning');
    expect(notes()[0]?.title).toBe('Sat two: Approach warning');

    log.acknowledge(newest());
    reports.set([{ ...report, severity: 'alarm', value: 0.5, detail: 'At seven' }]);
    TestBed.tick();
    expect([newest().severity(), newest().value(), newest().acknowledged()]).toEqual([
      'alarm',
      0.5,
      false,
    ]);
    expect([notes()[0]?.title, notes()[0]?.detail]).toEqual([
      'Sat two: Approach alarm',
      'At seven',
    ]);

    const { rows, until } = await render();
    await until(() => {
      expect(rows()[0]).toEqual([
        'Sat two · Approach',
        'Alarm',
        'Active, new',
        '0.5 km',
        '',
        '06:00:05',
      ]);
    });

    reports.set([{ ...report, severity: 'alarm', value: 0.5, clearedAt: START + 9000 }]);
    TestBed.tick();
    expect(log.condition('two')).toBe('nominal');
    expect(newest().clearedAt()).toBe(START + 9000);
    expect(notes()).toHaveLength(3);

    await modules.disable('test.source');
    TestBed.tick();
    expect(log.all().map((a) => a.satellite.id)).toEqual(['one']);
  });
});
