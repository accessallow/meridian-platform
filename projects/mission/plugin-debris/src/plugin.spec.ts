import { runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import {
  ContributionRegistry,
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
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import {
  Alarm,
  AlarmSource,
  Fleet,
  MissionClock,
  missionModelModule,
  OrbitalElements,
  Satellite,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import packageJson from '../package.json';
import { Approach } from './approach';
import { nextApproachAction, showApproachAction } from './approach-actions';
import { timeUntil } from './approach-node';
import { plugin } from './plugin';

const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

const START = Date.parse('2027-01-15T06:00:00Z');
const MINUTE = 60_000;
const satellite = (id: string, name: string, elements: Partial<OrbitalElements>) =>
  ({
    id,
    name,
    elements: {
      epoch: '2027-01-15T06:00:00Z',
      eccentricity: 0.0011,
      argumentOfPerigee: 90,
      bstar: 0.00003,
      ...elements,
    },
  }) as unknown as Satellite;
const heron = satellite('heron-1', 'Heron 1', {
  inclination: 52,
  raan: 60,
  meanAnomaly: 40,
  meanMotion: 15.05,
});
const petrel = satellite('petrel-1', 'Petrel 1', {
  inclination: 66,
  raan: 140,
  meanAnomaly: 210,
  meanMotion: 13.2,
});

async function boot(start = START) {
  const time = signal(start);
  const mission = defineModule({
    id: 'test.mission',
    displayName: 'Mission',
    version: '1.0.0',
    services: [
      service({
        id: 'test.clock',
        token: MissionClock,
        useValue: { time } as unknown as MissionClock,
      }),
      service({
        id: 'test.fleet',
        token: Fleet,
        useValue: { satellites: signal([heron, petrel]) } as unknown as Fleet,
      }),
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
      missionModelModule,
      orbitModule,
      mission,
      plugin,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const lookup = TestBed.inject(DefaultLookup);
  const reports = () => lookup.lookup(AlarmSource)?.reports() ?? [];
  const settle = () =>
    vi.waitFor(() => {
      TestBed.tick();
      expect(reports().length).toBeGreaterThan(1);
    }, PATIENT);
  return { lookup, reports, settle, time };
}

async function render() {
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await fixture.whenStable();
      check();
    }, PATIENT);
  const rows = () =>
    [...host.querySelectorAll<HTMLElement>('mc-approaches-view [role="row"][data-node]')].map((r) =>
      [...r.querySelectorAll('[role="gridcell"], [role="rowheader"]')].map((c) =>
        c.textContent.trim(),
      ),
    );
  return { host, rows, until, windows };
}

/** Where the plugin's own code runs. */
const own = () => TestBed.inject(ModuleManager).injectorFor({ contributors: ['mc.debris'] });

const brief = (reports: ReturnType<AlarmSource['reports']>) =>
  reports.map((r) => [
    r.satellite.id,
    r.severity,
    (r.raisedAt - START) / MINUTE,
    r.clearedAt === null ? null : new Date(r.clearedAt).toISOString().slice(11, 16),
  ]);

describe('the mc.debris plugin', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(plugin, packageJson);
  });

  it('reports the dangerous approaches of the next six hours, until they are over', async () => {
    const { reports, settle, time } = await boot();
    await settle();
    expect(brief(reports())).toEqual([
      ['heron-1', 'alarm', 0, null],
      ['petrel-1', 'warning', 0, null],
    ]);
    time.set(START + 80 * MINUTE);
    TestBed.tick();
    expect(brief(reports())).toEqual([
      ['heron-1', 'alarm', 0, '07:12'],
      ['petrel-1', 'warning', 0, null],
    ]);
  });

  it('starts with what is still to come', async () => {
    const { reports, time } = await boot(START + 80 * MINUTE);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(brief(reports())).toEqual([['petrel-1', 'warning', 80, null]]);
    }, PATIENT);
    expect(time()).toBe(START + 80 * MINUTE);
  });

  it('takes its menu and its alarms away when it is disabled', async () => {
    const { lookup, settle } = await boot();
    await settle();
    const menus = () =>
      TestBed.inject(ContributionRegistry)
        .folder('Menu')
        .entries()
        .map((e) => e.id);
    expect(menus()).toContain('Debris');
    await TestBed.inject(ModuleManager).disable('mc.debris');
    expect(menus()).not.toContain('Debris');
    expect(lookup.lookup(AlarmSource)).toBeNull();
  });

  it('lists the approaches, and shows the one that an alarm is about', async () => {
    const { reports, settle } = await boot();
    const { host, rows, until } = await render();
    await settle();
    const [, second] = reports();
    if (!second) throw new Error('no report');
    const alarm = { report: second } as unknown as Alarm;
    await runInInjectionContext(own(), () => showApproachAction.perform([alarm], {} as never));
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Approach)?.id).toBe(second.id);
    });
    expect(TestBed.inject(GlobalContext).lookup.lookup(Satellite)).toBe(petrel);
    expect(rows()[0]).toEqual([
      'Heron 1 · Fragment 90107',
      'Alarm',
      '07:12:00',
      '1 h 12 min',
      '0.62 km',
      '3.6 km/s',
    ]);
    const view = host.querySelector('mc-approaches-view');
    expect(view?.querySelector('figcaption')?.textContent).toMatch(
      /Fragment 90218 passes Petrel 1 at 3\.4\d km, 2\.\d+ km below\./,
    );
    expect(view?.querySelector('mc-encounter-plot svg')?.getAttribute('aria-label')).toMatch(
      /1 within 1 km/,
    );
    expect(view?.querySelectorAll('mc-encounter-plot g')).toHaveLength(rows().length);
    expect(view?.querySelectorAll('.selected')).toHaveLength(1);
  });

  it('goes to the next approach of the selected satellite', async () => {
    const { settle } = await boot();
    const { until } = await render();
    await settle();
    const actions = TestBed.inject(ActionService);
    expect(actions.state(nextApproachAction).enabled()).toBe(false);
    await runInInjectionContext(own(), () => nextApproachAction.perform([petrel], {} as never));
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Approach)?.satellite).toBe(petrel);
    });
    expect(actions.state(nextApproachAction).enabled()).toBe(true);
  });

  it('says how long it takes until something', () => {
    expect([30_000, 12 * MINUTE, 65 * MINUTE, -5].map((t) => timeUntil(t, 0))).toEqual([
      '30 s',
      '12 min',
      '1 h 05 min',
      '0 s',
    ]);
  });
});
