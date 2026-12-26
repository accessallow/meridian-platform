import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  provideMeridianActions,
  QuickSearchService,
} from '@meridian/actions';
import { coreModule, DefaultLookup, defineModule, GlobalContext, service } from '@meridian/core';
import { DialogDisplayer, dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { notificationsModule, NotificationService } from '@meridian/notifications';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import {
  Fleet,
  GroundStation,
  MissionClock,
  missionModelModule,
  Pass,
  PassPlan,
  Satellite,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import packageJson from '../../package.json';
import { passesModule } from './passes-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

const START = Date.parse('2027-01-15T06:00:00Z');
const MINUTE = 60_000;

const satellites = [0, 20].map((meanAnomaly, i) => ({
  id: `sat-${String(i + 1)}`,
  name: `Sat ${String(i + 1)}`,
  payload: 'Imaging',
  elements: {
    epoch: '2027-01-15T06:00:00Z',
    inclination: 97.8,
    raan: 335,
    eccentricity: 0.0011,
    argumentOfPerigee: 90,
    meanAnomaly,
    meanMotion: 14.89,
    bstar: 0.00003,
  },
})) as unknown as Satellite[];
const stations: GroundStation[] = [
  { id: 'north', name: 'North', latitude: 69.6, longitude: 19.2, altitude: 0.1, minElevation: 5 },
  { id: 'south', name: 'South', latitude: -33.1, longitude: -70.7, altitude: 0.7, minElevation: 5 },
];

async function boot() {
  const time = signal(START);
  const clock = { time, now: () => time() } as unknown as MissionClock;
  const fleet: Fleet = {
    operator: 'Test',
    satellites: signal(satellites),
    stations: signal(stations),
  };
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
      orbitModule,
      defineModule({
        id: 'test.mission',
        displayName: 'Mission',
        version: '1.0.0',
        services: [
          service({ id: 'test.clock', token: MissionClock, useValue: clock }),
          service({ id: 'test.fleet', token: Fleet, useValue: fleet }),
        ],
      }),
      passesModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const plan = TestBed.inject(DefaultLookup).lookup(PassPlan);
  if (!plan) throw new Error('no plan');
  await vi.waitFor(() => {
    TestBed.tick();
    expect(plan.upcoming().length).toBeGreaterThan(0);
  }, PATIENT);
  const passOf = (name: string, station: string): Pass => {
    const pass = plan
      .upcoming()
      .find((p) => p.satellite.name === name && p.station.name === station);
    if (!pass) throw new Error(`no pass of ${name} over ${station}`);
    return pass;
  };
  return { passOf, plan, time };
}

async function render() {
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  await windows.open('mc.passesView');
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  document.body.append(host);
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await fixture.whenStable();
      check();
    }, PATIENT);
  const bars = () => [...host.querySelectorAll<HTMLButtonElement>('mc-pass-timeline button')];
  await until(() => {
    expect(bars().length).toBeGreaterThan(0);
  });
  return { bars, host, until };
}

/** The dialog on the screen, and how to press one of its buttons. */
function dialog() {
  const root = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const press = async (label: string) => {
    await vi.waitFor(() => {
      TestBed.tick();
      const button = [...(root()?.querySelectorAll('button') ?? [])].find(
        (b) => b.textContent.trim() === label && !b.disabled,
      );
      if (!button) throw new Error(`no button ${label}`);
      button.click();
    }, PATIENT);
  };
  return { press, root };
}

function choose(root: ParentNode | null, selector: string, value: string): void {
  const select = root?.querySelector<HTMLSelectElement>(selector);
  if (!select) throw new Error(`no ${selector}`);
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

afterEach(() => {
  TestBed.inject(DialogDisplayer).closeAll();
  document.body.replaceChildren();
});

describe('passesModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(passesModule, packageJson);
  });

  it('knows the coming passes, in order, and forgets those that are over', async () => {
    const { passOf, plan, time } = await boot();
    const starts = plan.upcoming().map((p) => p.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    const first = passOf('Sat 1', 'South');
    expect(new Date(first.start).toISOString()).toContain('06:28:3');
    expect(first.maxElevation).toBeCloseTo(36.5, 0);
    time.set(first.end + 1000);
    expect(plan.upcoming()).not.toContain(first);
  });

  it('finds the same passes again when it looks further ahead', async () => {
    const { passOf, plan, time } = await boot();
    const [pass, count] = [passOf('Sat 1', 'South'), plan.upcoming().length];
    plan.book(pass, 'downlink');
    time.set(START + 31 * MINUTE);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(passOf('Sat 1', 'South')).not.toBe(pass);
    }, PATIENT);
    expect(count).toBeGreaterThan(5);
    expect(plan.bookingOf(passOf('Sat 1', 'South'))?.activity).toBe('downlink');
  });

  it('gives a station to one satellite at a time', async () => {
    const { passOf, plan } = await boot();
    const [one, two] = [passOf('Sat 1', 'South'), passOf('Sat 2', 'South')];
    plan.book(two, 'tracking');
    plan.book(two, 'commanding');
    expect(plan.bookings().map((b) => b.activity)).toEqual(['commanding']);
    expect(plan.conflictOf(two)).toBeNull();
    expect(plan.conflictOf(one)?.pass).toBe(two);
    expect(() => {
      plan.book(one, 'tracking');
    }).toThrow('South is booked for Sat 2 at that time.');
    plan.cancel(two);
    expect(plan.conflictOf(one)).toBeNull();
  });

  it('reminds the operator once, shortly before a booked pass', async () => {
    const { passOf, plan, time } = await boot();
    const pass = passOf('Sat 1', 'South');
    const notes = TestBed.inject(NotificationService).notifications;
    plan.book(pass, 'commanding');
    TestBed.tick();
    expect(notes()).toEqual([]);
    for (const seconds of [-119, -60, 30]) {
      time.set(pass.start + seconds * 1000);
      TestBed.tick();
    }
    expect(notes().map((n) => n.title)).toEqual(['Sat 1 over South']);
    expect(notes()[0]?.detail).toContain('Commanding, from 06:28:3');
  });

  it('can be stopped while it looks', async () => {
    const { plan } = await boot();
    const abort = new AbortController();
    const seen: number[] = [];
    const search = plan.find(satellites, stations, START, START + 60 * MINUTE, {
      signal: abort.signal,
      report: (done) => {
        seen.push(done);
        if (seen.length === 2) abort.abort();
      },
    });
    await expect(search).rejects.toThrow();
    expect(seen).toEqual([0.25, 0.5]);
  });

  it('shows the passes on a timeline that the keyboard goes through', async () => {
    const { passOf, plan } = await boot();
    const { bars, host, until } = await render();
    expect([...host.querySelectorAll('.station')].map((s) => s.textContent)).toEqual([
      'North',
      'South',
    ]);
    const label = 'S1, Sat 1 over South, 06:28 to 06:38, 9 min 5';
    const south = bars().find((b) => b.getAttribute('aria-label')?.startsWith(label));
    expect(south?.getAttribute('aria-label')).toMatch(/up to 36°, Free$/);
    south?.click();
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Satellite)?.name).toBe('Sat 1');
      expect(south?.getAttribute('aria-pressed')).toBe('true');
    });
    expect(bars().filter((b) => b.tabIndex === 0)).toEqual([south]);

    const press = async (key: string) => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      await until(() => {
        expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true');
      });
      return document.activeElement?.getAttribute('aria-label') ?? '';
    };
    south?.focus();
    expect(await press('Home')).toContain('over South');
    expect(await press('ArrowRight')).toContain('over South');
    expect(await press('ArrowUp')).toContain('over North');
    expect(await press('ArrowUp')).toContain('over North');
    expect(await press('End')).toContain('over North');
    expect(await press('ArrowLeft')).toContain('over North');
    expect(await press('ArrowDown')).toContain('over South');
    expect(await press('x')).toContain('over South');

    plan.book(passOf('Sat 2', 'South'), 'tracking');
    await until(() => {
      expect(bars().filter((b) => b.classList.contains('booked'))).toHaveLength(1);
      expect(south?.classList.contains('blocked')).toBe(true);
    });
    expect(south?.getAttribute('aria-label')).toContain('Station booked for Sat 2');
  });

  it('shows the same passes as a table, for the fleet, a satellite or the bookings', async () => {
    const { passOf, plan } = await boot();
    const { host, until } = await render();
    host.querySelector<HTMLButtonElement>('mc-passes-view .bar [mpIconButton]')?.click();
    const rows = () =>
      [...host.querySelectorAll('mc-passes-view [role="row"][data-node]')].map((r) =>
        r.textContent.replace(/\s+/g, ' ').trim(),
      );
    await until(() => {
      expect(rows().some((r) => r.startsWith('Sat 1 over South 06:28:3'))).toBe(true);
    });
    plan.book(passOf('Sat 1', 'South'), 'downlink');
    choose(host, 'mc-passes-view select', 'booked');
    await until(() => {
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toContain('Data downlink');
    });
    expect(host.querySelector('.count')?.textContent).toBe('1 pass in the next 12 hours');
  });

  it('plans a pass with a wizard: a satellite, one of its passes, and what for', async () => {
    const { plan } = await boot();
    const { press, root } = dialog();
    const done = TestBed.inject(ActionService).perform('mc.pass.planForSatellite');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(root()?.querySelector('#mc-plan-satellite')).toBeTruthy();
    }, PATIENT);
    choose(root(), '#mc-plan-satellite', 'sat-2');
    choose(root(), '#mc-plan-station', 'south');
    choose(root(), '#mc-plan-hours', '6');
    await press('Next');
    const options = () => [...(root()?.querySelectorAll('mc-plan-search label') ?? [])];
    await vi.waitFor(() => {
      TestBed.tick();
      expect(options()[0]?.textContent).toContain('South');
    }, PATIENT);
    options()[0]?.querySelector('input')?.click();
    await press('Next');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(root()?.querySelector('mc-plan-activity p')?.textContent).toContain(
        'Sat 2 over South',
      );
    }, PATIENT);
    root()?.querySelector<HTMLInputElement>('input[value="downlink"]')?.click();
    await press('Finish');
    await done;
    expect(plan.bookings().map((b) => [b.pass.satellite.name, b.activity])).toEqual([
      ['Sat 2', 'downlink'],
    ]);
    expect(TestBed.inject(NotificationService).notifications()[0]?.title).toBe('Pass booked');
  });

  it('books the selected pass, and cancels it again', async () => {
    const { passOf, plan } = await boot();
    const { bars, until } = await render();
    bars()
      .find((b) => b.getAttribute('aria-label')?.startsWith('S1, Sat 1 over South'))
      ?.click();
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Pass)?.satellite.name).toBe('Sat 1');
    });
    const actions = TestBed.inject(ActionService);
    const { press } = dialog();
    const done = actions.perform('mc.pass.plan');
    await press('Finish');
    await done;
    expect(plan.bookingOf(passOf('Sat 1', 'South'))?.activity).toBe('commanding');
    await actions.perform('mc.pass.cancel');
    expect(plan.bookings()).toEqual([]);
  });

  it('shows the next pass over a station once the plan has found one', async () => {
    const { plan, time } = await boot();
    const { until } = await render();
    const search = await TestBed.inject(QuickSearchService).search('south', {
      providers: ['mc.stations'],
    });
    // The pass that the result was made of is over by the time it is chosen.
    const before = plan.upcoming().find((p) => p.station.name === 'South');
    time.set((before?.end ?? 0) + 1000);
    await search[0]?.items[0]?.run();
    await until(() => {
      const next = plan.upcoming().find((p) => p.station.name === 'South');
      expect(next?.id).not.toBe(before?.id);
      expect(TestBed.inject(GlobalContext).lookup.lookup(Pass)?.id).toBe(next?.id);
    });
  });

  it('finds stations, and shows the next pass over the one chosen', async () => {
    const { plan } = await boot();
    const { host, until } = await render();
    const search = async (query: string) => {
      const groups = await TestBed.inject(QuickSearchService).search(query, {
        providers: ['mc.stations'],
      });
      return groups[0]?.items ?? [];
    };
    expect(await search(' ')).toEqual([]);
    const next = plan.upcoming().find((p) => p.station.name === 'South');
    // The view shows booked passes only, of which there are none.
    choose(host, 'mc-passes-view select', 'booked');
    const [south] = await search('south');
    expect(south?.detail).toContain(next?.satellite.name);
    await south?.run();
    await until(() => {
      expect(TestBed.inject(GlobalContext).lookup.lookup(Pass)?.id).toBe(next?.id);
      const pressed = host.querySelector('mc-pass-timeline [aria-pressed="true"]');
      expect(pressed?.getAttribute('data-pass')).toBe(next?.id);
    });
  });
});
