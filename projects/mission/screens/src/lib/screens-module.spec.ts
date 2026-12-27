import { Component, computed, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions } from '@meridian/actions';
import {
  ContributionOutlet,
  ContributionRegistry,
  coreModule,
  DefaultLookup,
  defineModule,
  CapabilityToken,
  service,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { optionsModule } from '@meridian/options';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import {
  CommandLink,
  CommandLog,
  Exercises,
  Fleet,
  LogEntry,
  MissionClock,
  missionModelModule,
  Pass,
  PassPlan,
  Satellite,
  SCREENS_FOLDER,
  TelemetrySource,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { simulationModule } from '@mc/simulation';
import packageJson from '../../package.json';
import { fixed } from './kit/mission-data';
import { odds } from './manoeuvre-screen';
import { screensModule } from './screens-module';

const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

const START = Date.parse('2027-01-15T06:00:00Z');

/** Shows a screen as a procedure does. */
@Component({
  selector: 'mc-test-stage',
  imports: [ContributionOutlet],
  template: `@if (entry(); as shown) {
    <mp-contribution-outlet [entry]="shown" [inputs]="inputs()" />
  }`,
})
class Stage {
  readonly screen = input.required<string>();
  readonly satellite = input.required<Satellite>();
  private readonly screens = TestBed.inject(ContributionRegistry).folder(SCREENS_FOLDER);
  protected readonly entry = computed(() =>
    this.screens.entries().find((e) => e.id === this.screen()),
  );
  protected readonly inputs = computed(() => ({ satellite: this.satellite() }));
}

function find<T>(key: CapabilityToken<T>): T {
  const found = TestBed.inject(DefaultLookup).lookup(key);
  if (!found) throw new Error('nothing found');
  return found;
}

async function boot() {
  const time = signal(START);
  const clock = { time, now: () => time(), paused: signal(false) } as unknown as MissionClock;
  const entries = signal<readonly LogEntry[]>([
    {
      time: START,
      satelliteId: 'heron-2',
      kind: 'command',
      text: 'A command of this shift',
      good: null,
    },
    { time: START, satelliteId: 'heron-1', kind: 'step', text: 'Of another', good: null },
  ]);
  const upcoming = signal<readonly Pass[]>([]);
  const plan = {
    upcoming,
    bookingOf: (pass: Pass) => (pass.id === 'later' ? { pass, activity: 'downlink' } : null),
  } as unknown as PassPlan;
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      windowsModule,
      dialogsModule,
      optionsModule,
      missionModelModule,
      orbitModule,
      defineModule({
        id: 'test.mission',
        displayName: 'Mission',
        version: '1.0.0',
        services: [
          // Before the clock of the simulation, so that the test sets the time.
          service({ id: 'test.clock', token: MissionClock, useValue: clock, position: 1 }),
          service({ id: 'test.plan', token: PassPlan, useValue: plan }),
          service({ id: 'test.log', token: CommandLog, useValue: { entries } }),
        ],
      }),
      simulationModule,
      screensModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  return { time, upcoming };
}

/** Starts an exercise and shows its satellite on a screen. */
async function show(screen: string, exerciseId: string) {
  const { time, upcoming } = await boot();
  const exercise = find(Exercises).all.find((e) => e.id === exerciseId);
  const satellite = find(Fleet)
    .satellites()
    .find((s) => s.id === exercise?.satelliteId);
  if (!satellite) throw new Error(`no satellite for ${exerciseId}`);
  find(Exercises).start(exerciseId);
  const fixture = TestBed.createComponent(Stage);
  fixture.componentRef.setInput('screen', screen);
  fixture.componentRef.setInput('satellite', satellite);
  const host = fixture.nativeElement as HTMLElement;
  const text = (part: Element | null | undefined) =>
    part?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const panel = (heading: string) => text(host.querySelector(`section[aria-label="${heading}"]`));
  const pass = async (seconds: number) => {
    time.update((t) => t + seconds * 1000);
    await fixture.whenStable();
  };
  const value = (pointId: string) => find(TelemetrySource).value(satellite.id, pointId);
  const until = async (met: () => boolean, minutes: number) => {
    for (let i = 0; i < minutes * 6 && !met(); i++) await pass(10);
    expect(met()).toBe(true);
  };
  const send = async (commandId: string) => {
    await until(() => find(CommandLink).contact(satellite.id) !== null, 600);
    const reply = find(CommandLink).send(satellite.id, commandId);
    await pass(2);
    expect(await reply).toMatchObject({ accepted: true });
  };
  // The exercise takes effect in the next step of the simulation.
  await pass(4);
  await vi.waitFor(async () => {
    await fixture.whenStable();
    expect(host.querySelector('mc-panel')).toBeTruthy();
  }, PATIENT);
  return { host, panel, pass, satellite, send, time, until, upcoming, value };
}

describe('screensModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(screensModule, packageJson);
  });

  it('shows only figures that the telemetry has', async () => {
    await boot();
    const known = find(TelemetrySource).points.map((p) => p.id);
    const screens = TestBed.inject(ContributionRegistry).folder(SCREENS_FOLDER).entries();
    expect(screens.map((s) => s.id)).toEqual([
      'downlink',
      'recovery',
      'power',
      'attitude',
      'manoeuvre',
    ]);
    for (const { attrs } of screens) {
      const figures = attrs['figures'] as readonly string[];
      expect(figures).toHaveLength(4);
      expect(known).toEqual(expect.arrayContaining([...figures]));
    }
  });
});

describe('the operating screens', () => {
  it('downlink: the files, the link and the recorder', async () => {
    const { host, panel, send, until, value } = await show('downlink', 'full-recorder');
    expect(panel('Files, in the order they are sent')).toContain('60 files, 22.3 GB');
    expect(panel('Recorder memory')).toContain('of 480 blocks in use');
    await send('antenna.point');
    await until(() => value('downlink.margin') > 1.5, 5);
    await send('downlink.start');
    await until(() => value('downlink.sent') > 10, 5);
    expect(panel('Files, in the order they are sent')).toContain('Good');
    expect(panel('Link budget')).toContain('Path loss');
    // Rounding never leaves a minus before nothing.
    expect(host.textContent).not.toMatch(/-0\.0(?!\d)/);
    expect(host.textContent).not.toContain('NaN');
  });

  it('downlink: the way across the sky, and the contacts to come', async () => {
    const { host, panel, pass, satellite, send, time, upcoming } = await show(
      'downlink',
      'full-recorder',
    );
    expect(host.querySelector('mc-sky-plot svg')?.getAttribute('aria-label')).toBe(
      'No contact is known',
    );
    await send('antenna.point');
    const station = find(CommandLink).contact(satellite.id);
    if (!station) throw new Error('no contact');
    const now = time();
    const minutes = (from: number, to: number) => ({
      satellite,
      station,
      start: now + from * 60_000,
      peak: now + ((from + to) / 2) * 60_000,
      end: now + to * 60_000,
      maxElevation: 41,
    });
    upcoming.set([
      { id: 'now', ...minutes(-1, 8) },
      { id: 'later', ...minutes(100, 110) },
      { id: 'too late', ...minutes(400, 410) },
    ]);
    await pass(2);
    expect(host.querySelector('mc-sky-plot svg')?.getAttribute('aria-label')).toBe(
      `Path of ${satellite.name} over ${station.name}, highest at 41 degrees`,
    );
    // Its place, which only a satellite in contact has.
    expect(host.querySelectorAll('mc-sky-plot circle.info')).toHaveLength(2);
    expect(panel(`Antenna and sky: ${station.name}`)).toContain('Elevation');
    const contacts = [...host.querySelectorAll('mc-contacts-panel .pass')];
    expect(contacts.map((c) => c.className.replace('pass', '').trim())).toEqual(['now', 'booked']);
    await pass(9 * 60);
    expect(host.querySelectorAll('mc-sky-plot circle.info')).toHaveLength(0);
  });

  it('recovery: which units work, why it failed, and what it wrote down', async () => {
    const { host, panel, send, until, value } = await show('recovery', 'safe-mode');
    await until(() => value('computer.safe') === 1, 5);
    expect(panel('Events around the fault')).not.toContain('Sun sensor 2');
    await send('events.read');
    expect(panel('Events around the fault').toLowerCase()).toContain('sun sensor 2');
    expect(panel('Bring-up order: what needs what')).toContain('Star tracker');
    expect(host.textContent).not.toContain('NaN');
  });

  it('power: the forecast of the charge, the cells and what is switched off', async () => {
    const { host, panel, send } = await show('power', 'weak-battery');
    await send('battery.preheat');
    expect(panel('Battery cells, 3 strings of 8')).not.toBe('');
    expect(panel('What is switched off, and in which order')).toContain('Second transmitter');
    expect(panel('Lowest charge in the last shadows')).toContain('Next');
    expect(host.textContent).not.toContain('NaN');
  });

  it('attitude: the wheels, the coils and the plan that slows them', async () => {
    const { host, panel, send, until, value } = await show('attitude', 'fast-wheels');
    expect(panel('Reaction wheels')).toContain('5,1');
    const before = panel('Slowing plan');
    await send('coils.on');
    await send('wheels.slow');
    expect(panel('Slowing plan')).not.toBe(before);
    await until(() => value('attitude.fastest') < 1500, 10);
    expect(panel('Reaction wheels')).not.toContain('5,1');
    expect(host.textContent).not.toContain('NaN');
  });

  it('manoeuvre: what comes close, the choice of burns and the go or no-go', async () => {
    const { host, panel, send } = await show('manoeuvre', 'debris');
    expect(panel('Where it passes the object')).toContain('Miss distance 0.78 km');
    expect(panel('Choose a burn')).toContain('C would meet another object at 3 km');
    expect(panel('Go or no-go')).toContain('Flight dynamics: a burn is loaded ○ Wait');
    await send('burn.load');
    expect(panel('Go or no-go')).toContain('Flight dynamics: a burn is loaded ✓ Go');
    expect(panel('Burn sequence')).toContain('Burn B');
    expect(host.querySelector('mc-log-panel')?.textContent).toContain('A command of this shift');
    expect(host.querySelector('mc-log-panel')?.textContent).not.toContain('Of another');
    expect(host.textContent).not.toContain('NaN');
  });

  it('manoeuvre: says so when nothing comes close', async () => {
    await boot();
    const [satellite] = find(Fleet).satellites();
    const fixture = TestBed.createComponent(Stage);
    fixture.componentRef.setInput('screen', 'manoeuvre');
    fixture.componentRef.setInput('satellite', satellite);
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Nothing is known to come close to Kestrel 1.',
      );
    }, PATIENT);
  });
});

describe('odds', () => {
  it.each([
    [1.56e-4, '1 in 6,400'],
    [2e-7, '1 in 5.0 million'],
    [1e-8, '1 in 100 million'],
    [1e-12, 'Below 1 in a billion'],
  ])('says %d as %s', (risk, text) => {
    expect(odds(risk)).toBe(text);
  });
});

describe('fixed', () => {
  it('rounds, without a minus before nothing', () => {
    expect([fixed(-0.04, 1), fixed(-0.06, 1), fixed(1.25, 0)]).toEqual(['0.0', '-0.1', '1']);
  });
});
