import { Component, input, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  provideMeridianActions,
  QuickSearchService,
} from '@meridian/actions';
import {
  coreModule,
  DefaultLookup,
  defineModule,
  ModuleManager,
  service,
  StartupTask,
} from '@meridian/core';
import { DialogDisplayer, dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { notificationsModule, NotificationService } from '@meridian/notifications';
import { IOProvider, outputModule } from '@meridian/output';
import { progressModule } from '@meridian/progress';
import {
  DataObjects,
  MemoryResourceProvider,
  RESOURCE_PROVIDER,
  resourcesModule,
} from '@meridian/resources';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import {
  CommandLink,
  CommandReply,
  Exercises,
  Fleet,
  GroundStation,
  MissionClock,
  MissionFocus,
  missionModelModule,
  Pass,
  PassPlan,
  Procedures,
  registerScreens,
  Satellite,
  TelemetryPoint,
  TelemetrySource,
} from '@mc/model';
import packageJson from '../../package.json';
import { COMMAND_LOG } from './mission-log';
import { exercisesAction, sendCommandAction } from './procedure-actions';
import { ProcedureFile } from './procedure-file';
import { ProcedureRunner } from './procedure-runner';
import { proceduresModule } from './procedures-module';
import { SAMPLE_PROCEDURES } from './samples';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

const START = Date.parse('2027-01-15T06:00:00Z');
const satellite = { id: 'one', name: 'Sat 1' } as unknown as Satellite;
const other = { id: 'two', name: 'Sat 2' } as unknown as Satellite;
const station = { id: 'south', name: 'South' } as unknown as GroundStation;
const points: TelemetryPoint[] = [
  { id: 'power.charge', name: 'Charge', subsystem: 'Power', unit: '%', decimals: 0 },
];

@Component({ selector: 'mc-test-screen', template: `Screen of {{ satellite().name }}` })
class TestScreen {
  readonly satellite = input.required<Satellite>();
}

/** A satellite that a test moves by hand. */
class Mission {
  readonly time = signal(START);
  readonly charge = signal(50);
  readonly station = signal<GroundStation | null>(null);
  readonly sent: string[] = [];
  answer: Partial<CommandReply> = {};

  readonly clock = {
    time: this.time,
    now: () => this.time(),
    paused: signal(false),
  } as unknown as MissionClock;
  readonly telemetry = {
    points,
    updated: this.time,
    value: () => this.charge(),
  } as unknown as TelemetrySource;
  readonly link: CommandLink = {
    commands: [
      { id: 'system.ping', name: 'Ping', description: 'Asks.' },
      { id: 'heater.reset', name: 'Reset', description: 'Resets.', critical: true },
    ],
    contact: () => this.station(),
    send: (_, commandId) => {
      this.sent.push(commandId);
      const contact = this.station();
      if (!contact) return Promise.reject(new Error('Sat 1 is not in contact.'));
      return Promise.resolve({
        accepted: true,
        detail: 'Fine',
        at: this.time(),
        station: contact,
        ...this.answer,
      });
    },
  };

  readonly begun = signal(false);
  readonly asked: string[] = [];
  readonly exercises: Exercises = {
    all: [
      {
        id: 'test',
        name: 'A test',
        description: 'Something happens.',
        satelliteId: 'one',
        procedure: 'Contact check',
      },
    ],
    started: () => this.begun(),
    start: (id) => {
      this.asked.push(id);
    },
  };
  readonly upcoming = signal<readonly Pass[]>([]);
  readonly plan = { upcoming: this.upcoming } as unknown as PassPlan;

  pass(seconds: number): void {
    this.time.update((t) => t + seconds * 1000);
    TestBed.tick();
  }
}

async function boot(files: Record<string, string> = SAMPLE_PROCEDURES) {
  const mission = new Mission();
  const focused = signal(satellite);
  const select = vi.fn((s: Satellite) => {
    focused.set(s);
  });
  const focus = {
    satellite: focused,
    node: signal(null),
    select,
  } as unknown as MissionFocus;
  const fleet = { satellites: signal([satellite, other]) } as unknown as Fleet;
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      nodesModule,
      windowsModule,
      dialogsModule,
      explorerModule,
      progressModule,
      notificationsModule,
      outputModule,
      resourcesModule,
      missionModelModule,
      defineModule({
        id: 'test.mission',
        displayName: 'Mission',
        version: '1.0.0',
        services: [
          service({ id: 'test.clock', token: MissionClock, useValue: mission.clock }),
          service({ id: 'test.telemetry', token: TelemetrySource, useValue: mission.telemetry }),
          service({ id: 'test.link', token: CommandLink, useValue: mission.link }),
          service({ id: 'test.plan', token: PassPlan, useValue: mission.plan }),
          service({ id: 'test.focus', token: MissionFocus, useValue: focus }),
          service({ id: 'test.fleet', token: Fleet, useValue: fleet }),
          service({ id: 'test.exercises', token: Exercises, useValue: mission.exercises }),
        ],
        layer: registerScreens(
          ...['downlink', 'recovery', 'power', 'attitude', 'manoeuvre'].map((id) => ({
            id,
            displayName: `The ${id} screen`,
            figures: ['power.charge', 'no.such'],
            component: () => Promise.resolve(TestScreen),
          })),
        ),
      }),
      proceduresModule,
    ],
    providers: [
      provideMeridianActions({ isMac: false }),
      provideMeridianWindows(),
      { provide: RESOURCE_PROVIDER, useValue: new MemoryResourceProvider(files) },
    ],
  });
  const runner = TestBed.inject(ModuleManager)
    .injectorFor({ contributors: ['mc.procedures'] })
    .get(ProcedureRunner);
  const fileAt = async (path: string): Promise<ProcedureFile> => {
    const data = await TestBed.inject(DataObjects).findPath(path);
    if (!(data instanceof ProcedureFile)) throw new Error(`${path} is no procedure`);
    await data.load();
    return data;
  };
  /** The command log, without colours. */
  const log = () =>
    TestBed.inject(IOProvider)
      .getIO(COMMAND_LOG)
      .lines()
      .map((l) => l.text);
  return { fileAt, log, mission, runner, select };
}

/** Boots with one procedure, made of `lines`, and starts it. */
async function run(...lines: string[]) {
  const platform = await boot({ '/p.procedure': `${lines.join('\n')}\n` });
  const file = await platform.fileAt('/p.procedure');
  const ended = platform.runner.start(file, satellite);
  return { ...platform, ended, file };
}

const settle = () =>
  vi.waitFor(() => {
    TestBed.tick();
  });

const newest = (runner: ProcedureRunner) => runner.runs()[0];
/** Does something to the newest run. */
const hold = (runner: ProcedureRunner, on: boolean) => {
  const run = newest(runner);
  if (run) runner.hold(run, on);
};
const stop = (runner: ProcedureRunner) => {
  const run = newest(runner);
  if (run) runner.stop(run);
};

/** Waits until the runner says that it waits for something, and what. */
const waitsFor = (runner: ProcedureRunner, text: string) =>
  vi.waitFor(() => {
    TestBed.tick();
    expect(newest(runner)?.waiting()).toBe(text);
  }, PATIENT);

async function press(label: string) {
  await vi.waitFor(() => {
    TestBed.tick();
    const button = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] button, [role="alertdialog"] button',
      ),
    ].find((b) => b.textContent.trim() === label);
    if (!button) throw new Error(`no button ${label}`);
    button.click();
  }, PATIENT);
}

afterEach(() => {
  TestBed.inject(DialogDisplayer).closeAll();
  document.body.replaceChildren();
});

describe('proceduresModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(proceduresModule, packageJson);
  });
});

describe('ProcedureRunner', () => {
  it('goes through every kind of step by mission time, and logs what it does', async () => {
    const { ended, log, mission, runner } = await run(
      'title Test',
      'note Look',
      'check power.charge < 60',
      'wait contact',
      'wait 1 min',
      'confirm Go?',
      'send heater.reset',
      'verify power.charge > 60 within 2 min',
    );
    await waitsFor(runner, 'Waiting for contact');
    expect(newest(runner)?.states()).toEqual([
      'done',
      'done',
      'running',
      ...Array<string>(4).fill('todo'),
    ]);
    expect(runner.active()).toHaveLength(1);
    mission.station.set(station);
    await waitsFor(runner, 'Until 06:01:00');
    mission.pass(59);
    expect(newest(runner)?.waiting()).toBe('Until 06:01:00');
    mission.pass(1);
    await waitsFor(runner, 'Waiting for your decision');
    expect(mission.sent).toEqual([]);
    await press('Go');
    await waitsFor(runner, 'Until 06:03:00 at the latest');
    expect(mission.sent).toEqual(['heater.reset']);
    mission.charge.set(61);
    TestBed.tick();
    expect(await ended).toBe('done');
    expect(newest(runner)?.states()).toEqual(Array<string>(7).fill('done'));
    expect(runner.active()).toEqual([]);
    expect(log()).toEqual([
      '06:00:00  Sat 1: Test started',
      '06:00:00  Sat 1: 1. Look',
      '06:00:00  Sat 1: 2. Check that Charge is below 60 %',
      '06:00:00  Sat 1: 3. Wait for contact with a ground station',
      '06:00:00  Sat 1: 4. Wait for 1 min',
      '06:01:00  Sat 1: 5. Go?',
      '06:01:00  Sat 1: Go',
      '06:01:00  Sat 1: 6. Send “Reset”',
      '06:01:00  Sat 1 ← heater.reset',
      '06:01:00  Sat 1 → Fine (South)',
      '06:01:00  Sat 1: 7. Verify that Charge is above 60 % within 2 min',
      '06:01:00  Sat 1: Test finished',
    ]);
    expect(TestBed.inject(NotificationService).notifications()[0]?.title).toBe(
      'Sat 1: Test finished',
    );
  });

  it('says when the next contact is as soon as the plan knows', async () => {
    const { ended, mission, runner } = await run('wait contact');
    await waitsFor(runner, 'Waiting for contact');
    expect(newest(runner)?.period()).toBeNull();
    mission.pass(10);
    const start = START + 60_000;
    mission.upcoming.set([{ satellite, station, start } as unknown as Pass]);
    await waitsFor(runner, 'South at 06:01:00');
    expect(newest(runner)?.period()).toEqual({ from: START, until: start });
    mission.station.set(station);
    await settle();
    expect(await ended).toBe('done');
    expect(newest(runner)?.period()).toBeNull();
  });

  it('ends at a step that does not come out, and says why', async () => {
    const { ended, log, runner } = await run('check power.charge > 60', 'send system.ping');
    expect(await ended).toBe('failed');
    expect(newest(runner)?.states()).toEqual(['failed', 'todo']);
    expect(log().at(-1)).toBe('06:00:00  Sat 1: p.procedure ended at step 1: Charge is 50 %');
    const [note] = TestBed.inject(NotificationService).notifications();
    expect([note?.category, note?.detail]).toEqual(['error', 'Charge is 50 %']);
    const open = vi.spyOn(TestBed.inject(WindowManager), 'open').mockResolvedValue(null);
    void note?.actions[0]?.perform();
    expect(open).toHaveBeenCalledWith('meridian.output');
  });

  it('gives up on a value that does not come in time', async () => {
    const { ended, log, mission, runner } = await run('verify power.charge > 60 within 30 s');
    await waitsFor(runner, 'Until 06:00:30 at the latest');
    mission.pass(31);
    expect(await ended).toBe('failed');
    expect(log().at(-1)).toContain('Charge is still 50 %');
  });

  it('does not go on after a no-go, a refusal or a lost contact', async () => {
    const first = await run('confirm Go?', 'send system.ping');
    await press('No-go');
    expect(await first.ended).toBe('failed');
    expect(first.log().at(-1)).toContain('No-go');
    expect(first.mission.sent).toEqual([]);

    const again = () => void first.runner.start(first.file, satellite);
    again();
    await press('Go');
    await vi.waitFor(() => {
      expect(first.log().at(-1)).toContain('Sat 1 is not in contact.');
    }, PATIENT);
    first.mission.station.set(station);
    first.mission.answer = { accepted: false, detail: 'Not now' };
    again();
    await press('Go');
    await vi.waitFor(() => {
      expect(first.log().at(-1)).toContain('ended at step 2: Not now');
    }, PATIENT);
  });

  it('stops when the operator says so', async () => {
    const { ended, log, runner } = await run('wait 10 min', 'send system.ping');
    await waitsFor(runner, 'Until 06:10:00');
    await TestBed.inject(ActionService).perform('mc.procedure.stop');
    expect(await ended).toBe('stopped');
    expect(log().at(-1)).toContain('Stopped by the operator');
  });

  it('waits before the next step while it is on hold', async () => {
    const { ended, log, mission, runner } = await run('wait 1 min', 'send system.ping');
    mission.station.set(station);
    await waitsFor(runner, 'Until 06:01:00');
    hold(runner, true);
    hold(runner, true);
    expect(newest(runner)?.held()).toBe(true);
    mission.pass(60);
    await waitsFor(runner, 'On hold');
    // The step that waits is the present one.
    expect(newest(runner)?.states()).toEqual(['done', 'running']);
    mission.pass(600);
    expect(mission.sent).toEqual([]);
    hold(runner, false);
    await settle();
    expect(await ended).toBe('done');
    expect(mission.sent).toEqual(['system.ping']);
    expect(newest(runner)?.ended()).toBe(START + 660_000);
    expect(log().filter((l) => /Hold|Go on/.test(l))).toEqual([
      '06:00:00  Sat 1: Hold',
      '06:11:00  Sat 1: Go on',
    ]);
    // There is nothing left to hold.
    hold(runner, true);
    expect(newest(runner)?.held()).toBe(false);
  });

  it('can be stopped while it is on hold', async () => {
    const { ended, runner } = await run('wait 1 min', 'send system.ping');
    await waitsFor(runner, 'Until 06:01:00');
    hold(runner, true);
    stop(runner);
    expect(await ended).toBe('stopped');
    expect(newest(runner)?.held()).toBe(false);
  });

  it('runs one procedure at a time on a satellite, and only one without mistakes', async () => {
    const { ended, fileAt, file, runner } = await run('wait 10 min');
    await waitsFor(runner, 'Until 06:10:00');
    await expect(runner.start(file, satellite)).rejects.toThrow('already running on Sat 1');
    stop(runner);
    await ended;
    const same = await fileAt('/p.procedure');
    for (const [text, problem] of [
      ['launch', 'begins with “launch”'],
      ['note a\nsend x', 'Step 2: There is no command “x”'],
      ['# nothing', 'The procedure has no steps.'],
    ] as const) {
      same.setText(text);
      await expect(runner.start(same, satellite)).rejects.toThrow(problem);
    }
  });
});

describe('Several procedures at the same time', () => {
  const FILES = {
    '/a.procedure': 'title A\nwait 5 min\n',
    '/b.procedure': 'title B\nwait 9 min\n',
  };

  it('run on a satellite each, and are held and stopped by themselves', async () => {
    const { fileAt, log, mission, runner } = await boot(FILES);
    const first = runner.start(await fileAt('/a.procedure'), satellite);
    const second = runner.start(await fileAt('/b.procedure'), other);
    await waitsFor(runner, 'Until 06:09:00');
    const [b, a] = runner.active();
    if (!a || !b) throw new Error('not both are running');
    expect([a, b].map((r) => r.satellite.name)).toEqual(['Sat 1', 'Sat 2']);
    runner.hold(b, true);
    expect([a.held(), b.held()]).toEqual([false, true]);
    mission.pass(300);
    expect(await first).toBe('done');
    expect(runner.active()).toEqual([b]);
    runner.stop(b);
    expect(await second).toBe('stopped');
    expect(log().filter((l) => /Hold|finished|ended/.test(l))).toEqual([
      '06:00:00  Sat 2: Hold',
      '06:05:00  Sat 1: A finished',
      '06:05:00  Sat 2: B ended at step 1: Stopped by the operator',
    ]);

    // A new run takes the place of the last one on its satellite only.
    void runner.start(b.file, satellite);
    await waitsFor(runner, 'Until 06:14:00');
    expect(runner.runs().map((r) => [r.satellite.name, r.file.title()])).toEqual([
      ['Sat 1', 'B'],
      ['Sat 2', 'B'],
    ]);
  });

  it('ask for their decisions where they are shown, and not in a dialog', async () => {
    const { fileAt, log, mission, runner } = await boot({
      ...FILES,
      '/c.procedure': 'title C\nconfirm Now?\nsend system.ping\n',
    });
    mission.station.set(station);
    const windows = TestBed.inject(WindowManager);
    await windows.restore();
    const fixture = TestBed.createComponent(Workspace);
    const host = fixture.nativeElement as HTMLElement;
    const until = (check: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        check();
      }, PATIENT);
    const file = await fileAt('/c.procedure');
    await file.open();
    const lasting = runner.start(await fileAt('/a.procedure'), other);
    const refused = runner.start(file, satellite);
    const question = () => host.querySelector('mc-decision [role="group"]');
    const press = (label: string) =>
      [...(question()?.querySelectorAll('button') ?? [])]
        .find((b) => b.textContent.trim() === label)
        ?.click();
    await until(() => {
      expect(question()?.getAttribute('aria-label')).toBe('Go / no-go for Sat 1');
      expect(question()?.querySelector('p')?.textContent.trim()).toBe('Sat 1: Now?');
    });
    expect(document.querySelector('[role="alertdialog"], [role="dialog"]')).toBeNull();
    const [note] = TestBed.inject(NotificationService).notifications();
    expect([note?.title, note?.detail]).toEqual(['Sat 1 waits for your decision', 'Now?']);
    press('No-go');
    expect(await refused).toBe('failed');
    expect(mission.sent).toEqual([]);

    const accepted = runner.start(file, satellite);
    void note?.actions[0]?.perform();
    const go = () =>
      host.querySelector<HTMLButtonElement>('mc-runs-view button[aria-label="Go, Sat 1"]');
    await until(() => {
      expect(go()).toBeTruthy();
      expect(host.querySelector('mc-runs-view header')?.textContent.trim()).toBe(
        '2 running, 1 waiting for your decision',
      );
    });
    go()?.click();
    expect(await accepted).toBe('done');
    expect(mission.sent).toEqual(['system.ping']);
    expect(log()).toContain('06:00:00  Sat 1: Go');

    // A question goes with its run.
    const stopped = runner.start(file, satellite);
    await waitsFor(runner, 'Waiting for your decision');
    stop(runner);
    expect(await stopped).toBe('stopped');
    expect(newest(runner)?.question()).toBeNull();
    stop(runner);
    runner.active().forEach((run) => {
      runner.stop(run);
    });
    expect(await lasting).toBe('stopped');
  });

  it('are run and stopped by the actions on the satellite in focus', async () => {
    const { fileAt, runner, select } = await boot(FILES);
    const actions = TestBed.inject(ActionService);
    await TestBed.inject(WindowManager).restore();
    const fixture = TestBed.createComponent(Workspace);
    await (await fileAt('/a.procedure')).open();
    const enabled = (id: string) => {
      TestBed.tick();
      const action = actions.find(id)?.action;
      return action && actions.state(action).enabled();
    };
    // Once the editor is there, it is about its file.
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(enabled('mc.procedure.run')).toBe(true);
    }, PATIENT);
    expect(enabled('mc.procedure.stop')).toBe(false);
    void actions.perform('mc.procedure.run');
    await waitsFor(runner, 'Until 06:05:00');
    expect(enabled('mc.procedure.run')).toBe(false);
    select(other);
    expect(enabled('mc.procedure.run')).toBe(true);
    // Nothing runs on this one, so the only run is meant.
    expect(enabled('mc.procedure.stop')).toBe(true);
    void actions.perform('mc.procedure.run');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(runner.active().map((r) => r.satellite.name)).toEqual(['Sat 2', 'Sat 1']);
    }, PATIENT);
    await actions.perform('mc.procedure.stop');
    await vi.waitFor(() => {
      expect(runner.active().map((r) => r.satellite.name)).toEqual(['Sat 1']);
    }, PATIENT);
    // With two runs, and neither on the satellite in focus, none is meant.
    void runner.start(await fileAt('/b.procedure'), other);
    await waitsFor(runner, 'Until 06:09:00');
    select({ id: 'three', name: 'Sat 3' } as unknown as Satellite);
    expect(enabled('mc.procedure.stop')).toBe(false);
  });

  it('are listed with how far they are, and shown, held and aborted there', async () => {
    const { fileAt, mission, runner, select } = await boot(FILES);
    const windows = TestBed.inject(WindowManager);
    await windows.restore();
    const fixture = TestBed.createComponent(Workspace);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    await windows.open('mc.runsView');
    const until = (check: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        check();
      }, PATIENT);
    const text = (selector: string) =>
      [...host.querySelectorAll(`mc-runs-view ${selector}`)].map((e) =>
        e.textContent.replace(/\s+/g, ' ').trim(),
      );
    const click = async (label: string) => {
      host.querySelector<HTMLButtonElement>(`mc-runs-view button[aria-label="${label}"]`)?.click();
      await fixture.whenStable();
    };
    await until(() => {
      expect(text('header')).toEqual(['No procedure is running']);
    });
    expect(text('.none')[0]).toContain('Mission › Exercises');

    mission.upcoming.set([
      {
        satellite: other,
        station,
        start: START + 120_000,
        end: START + 600_000,
      } as unknown as Pass,
    ]);
    void runner.start(await fileAt('/a.procedure'), satellite);
    void runner.start(await fileAt('/b.procedure'), other);
    await until(() => {
      expect(text('li')).toHaveLength(2);
      expect(text('small')).toEqual(['Until 06:05:00, 05:00 left', 'Until 06:09:00, 09:00 left']);
    });
    expect(text('header')).toEqual(['2 running']);
    expect(text('.who strong, .who .title')).toEqual(['Sat 1', 'A', 'Sat 2', 'B']);
    expect(text('dl')[1]).toBe('Next: Southin 02:00Running for00:00');

    await click('Hold, Sat 2');
    expect(text('header')).toEqual(['2 running, 1 on hold']);
    expect(text('.standing')).toEqual(['Running', 'On hold']);
    await click('Go on, Sat 2');
    expect(text('.standing')).toEqual(['Running', 'Running']);

    await click('Show, Sat 2');
    expect(select).toHaveBeenLastCalledWith(other);
    await until(() => {
      expect(windows.isOpen('meridian.document:/b.procedure')).toBe(true);
    });
    await click('Abort, Sat 1');
    await until(() => {
      // Those that are over stand below.
      expect(text('.who strong, .who .title')).toEqual(['Sat 2', 'B', 'Sat 1', 'A']);
      expect(text('.standing')).toEqual(['Running', 'Stopped']);
    });
    mission.station.set(station);
    mission.pass(540);
    await until(() => {
      expect(text('.standing')).toEqual(['Stopped', 'Finished']);
      expect(text('header')).toEqual(['No procedure is running']);
    });
    expect(text('.progress')[1]).toContain('All steps are done');
  });
});

describe('the sample procedures', () => {
  it('have no mistakes but the points and commands this test lacks', async () => {
    const { fileAt } = await boot();
    for (const path of Object.keys(SAMPLE_PROCEDURES)) {
      const file = await fileAt(path);
      const { problems, steps, title } = file.procedure();
      expect(problems).toEqual([]);
      expect(title).toBe(path.replace(/^.*\/|\.procedure$/g, ''));
      for (const { problem } of steps) {
        if (problem) expect(problem).toMatch(/^There is no (command|telemetry point)/);
      }
    }
  });
});

describe('a workspace that is older than some samples', () => {
  const path = (name: string) => `/Procedures/${name}.procedure`;
  const start = () => TestBed.inject(DefaultLookup).lookup(StartupTask)?.run();
  const names = async () =>
    (await TestBed.inject(RESOURCE_PROVIDER).list('/Procedures')).map((r) => r.path).sort();

  it('gets the new ones at startup, and keeps what the operator changed or deleted', async () => {
    // "Contact check" and "Save power" were deleted, and "Image downlink" is the operator's own.
    await boot({
      [path('Battery recovery')]: 'note mine\n',
      [path('Image downlink')]: 'note own\n',
    });
    await start();
    const storage = TestBed.inject(RESOURCE_PROVIDER);
    expect(await names()).toEqual(
      Object.keys(SAMPLE_PROCEDURES)
        .filter((p) => p !== path('Contact check') && p !== path('Save power'))
        .sort(),
    );
    expect(await storage.read(path('Battery recovery'))).toBe('note mine\n');
    expect(await storage.read(path('Image downlink'))).toBe('note own\n');
    expect(await storage.read(path('Debris avoidance'))).toBe(
      SAMPLE_PROCEDURES[path('Debris avoidance')],
    );

    await storage.delete(path('Debris avoidance'));
    await start();
    expect(await names()).not.toContain(path('Debris avoidance'));
  });

  it('gets them without the folder too', async () => {
    await boot({});
    await start();
    expect(await names()).toHaveLength(5);
  });
});

describe('the Steps of a procedure', () => {
  async function open(text: string) {
    const platform = await boot({ '/p.procedure': text });
    const windows = TestBed.inject(WindowManager);
    await windows.restore();
    const fixture = TestBed.createComponent(Workspace);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    const until = (check: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        check();
      }, PATIENT);
    const file = await platform.fileAt('/p.procedure');
    await file.open();
    const steps = () => host.querySelector('mc-steps-element');
    await until(() => {
      expect(steps()?.querySelector('li input')).toBeTruthy();
    });
    const tool = async (label: string) => {
      const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      if (!button) throw new Error(`no tool ${label}`);
      button.click();
      await fixture.whenStable();
    };
    const set = async (selector: string, index: number, value: string) => {
      const field = steps()?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(selector)[
        index
      ];
      if (!field) throw new Error(`no ${selector}`);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      await fixture.whenStable();
    };
    return { ...platform, file, set, steps, tool, until };
  }

  it('changes the text, keeps the comments, and can be undone', async () => {
    const { file, set, steps, tool } = await open('# why\nnote a\nwait contact\n');
    await set('input', 0, ' b ');
    expect(file.text()).toBe('# why\nnote b\nwait contact\n');
    await set('select', 1, 'send');
    expect(file.text()).toBe('# why\nnote b\nsend system.ping\n');
    await set('input', 1, 'nothing');
    expect(steps()?.querySelector('.hint.problem')?.textContent).toContain('no command “nothing”');
    expect(steps()?.querySelectorAll('input')[1]?.getAttribute('aria-invalid')).toBe('true');
    await tool('Move Step Down');
    expect(file.text()).toBe('# why\nsend nothing\nnote b\n');
    await tool('Move Step Up');
    await tool('Add Step');
    expect(file.text()).toBe('# why\nnote b\nnote What the operator should know\nsend nothing\n');
    await tool('Remove Step');
    expect(file.text()).toBe('# why\nnote b\nsend nothing\n');
    expect(file.modified()).toBe(true);
    const actions = TestBed.inject(ActionService);
    for (let i = 0; i < 7; i++) await actions.perform('meridian.undo');
    expect(file.text()).toBe('# why\nnote a\nwait contact\n');
    expect(file.modified()).toBe(false);
  });

  it('follows the run, on the satellite in focus', async () => {
    const { mission, runner, steps, until } = await open(
      'title T\nwait contact\nsend system.ping\n',
    );
    expect(steps()?.querySelector('header')?.textContent).toContain(
      'Runs on Sat 1, which is not in contact.',
    );
    const done = TestBed.inject(ActionService).perform('mc.procedure.run');
    await until(() => {
      expect(steps()?.querySelector('[aria-current="step"]')?.textContent).toContain(
        'Wait for contact',
      );
    });
    expect(steps()?.querySelector('input')).toBeNull();
    expect(steps()?.querySelector('header')?.textContent).toContain('Running on Sat 1');
    mission.station.set(station);
    await settle();
    await done;
    await until(() => {
      expect(steps()?.querySelectorAll('li.done')).toHaveLength(2);
    });
    expect(steps()?.querySelector('header')?.textContent).toContain(
      'in contact with South. Last run, on Sat 1: finished.',
    );
    expect(newest(runner)?.outcome()).toBe('done');
  });

  it('says what keeps a procedure from running', async () => {
    const { runner, steps, until } = await open('note a\nlaunch\n');
    await until(() => {
      expect(steps()?.querySelector('[role="alert"]')?.textContent).toContain('launch');
    });
    const done = TestBed.inject(ActionService).perform('mc.procedure.run');
    await press('OK');
    await done;
    expect(runner.runs()).toEqual([]);
  });
});

describe('the Flow of a procedure', () => {
  async function start(text: string, prepare: (mission: Mission) => void = () => undefined) {
    const platform = await boot({ '/p.procedure': text });
    prepare(platform.mission);
    await TestBed.inject(WindowManager).restore();
    const fixture = TestBed.createComponent(Workspace);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    const file = await platform.fileAt('/p.procedure');
    await file.open();
    const until = (check: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        check();
      }, PATIENT);
    const shown = (selector: string) =>
      host.querySelector(`mc-flow-element ${selector}`)?.textContent.replace(/\s+/g, ' ').trim();
    await until(() => {
      expect(host.querySelector('mc-steps-element li input')).toBeTruthy();
    });
    const ended = TestBed.inject(ActionService).perform('mc.procedure.run');
    await until(() => {
      expect(shown('h2')).toBe('T');
    });
    return { ...platform, ended, file, host, shown, until };
  }

  it('comes to the front with a run, and shows what the step reads or sends', async () => {
    const { ended, host, mission, shown, until } = await start(
      'title T\ncheck power.charge < 60\nwait contact\nsend system.ping\nverify power.charge > 60 within 2 min\n',
    );
    expect(host.querySelector('[role="tab"][aria-selected="true"]')).toBeTruthy();
    // Control goes through the check, although the runner is past it already.
    await until(() => {
      expect(shown('[aria-current="step"]')).toContain('Charge: 50 %');
      expect(shown('.now')).toBe('Latest telemetry from Battery: Charge');
      expect(host.querySelector('mc-flow-element .active')?.getAttribute('data-part')).toBe(
        'battery',
      );
    });
    await until(() => {
      expect(shown('[aria-current="step"]')).toContain('Waiting for contact');
    });
    expect(shown('[aria-current="step"] .what')).toBe('Contact with a ground station');
    expect(shown('.status')).toBe('Running on Sat 1: step 2 of 4');
    expect(shown('[data-part="station"]')).toContain('No contact');
    mission.station.set(station);
    await until(() => {
      expect(shown('.now')).toBe('Command to Computer: Ping');
    });
    expect(shown('[data-part="station"] .name')).toBe('South');
    await until(() => {
      expect(shown('[aria-current="step"]')).toContain('T−02:00');
    });
    mission.pass(30);
    await until(() => {
      expect(shown('[aria-current="step"]')).toContain('T−01:30');
      expect(host.querySelector<HTMLElement>('.bar span')?.style.inlineSize).toBe('25%');
    });
    mission.charge.set(61);
    await settle();
    await ended;
    await until(() => {
      expect(shown('.status')).toBe('Finished on Sat 1');
      expect(host.querySelectorAll('mc-flow-element li.done')).toHaveLength(4);
    });
    expect(shown('.now')).toBe('Nothing is being sent');
  });

  it('stays where a run failed, until the steps change', async () => {
    const { ended, file, host, shown, until } = await start(
      'title T\nnote a\ncheck power.charge > 60\nnote b\n',
    );
    await ended;
    await until(() => {
      expect(shown('li.failed')).toContain('Charge: 50 %');
    });
    expect(shown('.status')).toBe('Failed on Sat 1');
    expect(host.querySelector('[data-part].failed')?.getAttribute('data-part')).toBe('battery');
    expect(host.querySelectorAll('mc-flow-element li.done')).toHaveLength(1);
    file.setText('title T\nnote a\n');
    await until(() => {
      expect(shown('.status')).toBe('Ready to run on Sat 1');
    });
  });
});

describe('the Screen of a procedure', () => {
  const PATH = '/Procedures/Contact check.procedure';

  async function render(files: Record<string, string>) {
    const platform = await boot(files);
    await TestBed.inject(WindowManager).restore();
    const fixture = TestBed.createComponent(Workspace);
    const host = fixture.nativeElement as HTMLElement;
    document.body.append(host);
    const until = (check: () => void) =>
      vi.waitFor(async () => {
        await fixture.whenStable();
        check();
      }, PATIENT);
    const shown = (selector = '') =>
      host.querySelector(`mc-screen-element ${selector}`)?.textContent.replace(/\s+/g, ' ').trim();
    const click = async (label: string) => {
      const button = [...host.querySelectorAll<HTMLButtonElement>('mc-screen-element button')].find(
        (b) => b.textContent.trim() === label,
      );
      if (!button) throw new Error(`no button ${label}`);
      button.click();
      await fixture.whenStable();
    };
    return { ...platform, click, host, shown, until };
  }

  const exercises = () =>
    runInInjectionContext(
      TestBed.inject(ModuleManager).injectorFor({ contributors: ['mc.procedures'] }),
      () => exercisesAction.menuItems?.([]) ?? [],
    );

  it('comes with an exercise, and runs, holds and aborts the procedure', async () => {
    const { click, host, mission, runner, select, shown, until } = await render({
      [PATH]: 'title Contact check\nscreen power\ncheck power.charge < 60\nwait contact\nnote b\n',
    });
    expect(exercises().map((e) => e.label)).toEqual(['A test: Contact check']);
    await exercises()[0]?.run();
    expect(select).toHaveBeenCalledWith(satellite);
    expect(mission.asked).toEqual(['test']);
    await until(() => {
      expect(shown('.screen')).toBe('Screen of Sat 1');
    });
    // Until it has taken effect, a run would fail at its first step.
    const run = () =>
      host.querySelector<HTMLButtonElement>('mc-screen-element button.run')?.disabled;
    expect(shown('.exercise')).toContain('Starting…');
    expect(run()).toBe(true);
    mission.begun.set(true);
    await until(() => {
      expect(shown('.exercise')).toContain('Started.');
    });
    expect(run()).toBe(false);
    expect(shown('[role="status"]')).toBe('Sat 1: Ready to run');
    // A figure that the telemetry does not have is left out.
    expect(shown('dl')).toMatch(/Charge50 %Alarms0 open$/);

    await click('Run');
    await until(() => {
      expect(shown('[aria-current="step"]')).toContain('Waiting for contact');
    });
    expect(shown('.exercise')).toBeUndefined();
    expect(shown('h3')).toBe('Steps 2 to go');
    await click('Hold');
    expect(shown('[role="status"]')).toBe('Sat 1: On hold');
    await click('Go on');
    expect(shown('[role="status"]')).toBe('Sat 1: Running');
    await click('Abort');
    await until(() => {
      expect(shown('[role="status"]')).toBe('Sat 1: Stopped');
    });
    expect(runner.active()).toEqual([]);
  });

  it('keeps the satellite of its exercise while the operator looks at another one', async () => {
    const { fileAt, host, mission, runner, select, shown, until } = await render({
      [PATH]: 'title Contact check\nscreen power\nwait 5 min\n',
      '/b.procedure': 'title B\nwait 9 min\n',
    });
    const button = () => host.querySelector<HTMLButtonElement>('mc-screen-element button.run');
    void runner.start(await fileAt('/b.procedure'), other);
    await exercises()[0]?.run();
    mission.begun.set(true);
    select(other);
    await until(() => {
      expect(shown('[role="status"]')).toBe('Sat 1: Ready to run');
      expect(button()?.textContent.trim()).toBe('Run');
      expect(button()?.disabled).toBe(false);
    });
    button()?.click();
    await until(() => {
      expect(shown('[role="status"]')).toBe('Sat 1: Running');
      expect(runner.active()).toHaveLength(2);
    });
    // The situation of a satellite does not change under its procedure.
    expect(exercises()[0]?.disabled).toBe(false);
    mission.begun.set(false);
    expect(exercises()[0]?.disabled).toBe(true);

    // When it is over, the next run is on the satellite in focus, which is busy.
    mission.pass(300);
    select(other);
    await until(() => {
      expect(button()?.textContent.trim()).toBe('Run on Sat 2');
      expect(button()?.disabled).toBe(true);
    });
  });

  it('says what a satellite is busy with', async () => {
    const { fileAt, runner, shown, until } = await render({
      [PATH]: 'title Contact check\nscreen power\nwait 5 min\n',
      '/b.procedure': 'title B\nwait 9 min\n',
    });
    void runner.start(await fileAt('/b.procedure'), satellite);
    await (await fileAt(PATH)).open({ element: 'screen' });
    await until(() => {
      expect(shown('[role="status"]')).toBe('Sat 1: Busy with B');
    });
  });

  it('is written again when the workspace no longer has the procedure', async () => {
    const { fileAt } = await render({});
    await exercises()[0]?.run();
    expect((await fileAt(PATH)).text()).toBe(SAMPLE_PROCEDURES[PATH]);
  });

  it('says which screens there are when the procedure asks for none', async () => {
    const { fileAt, shown, until } = await render({ '/p.procedure': 'note a\n' });
    await (await fileAt('/p.procedure')).open({ element: 'screen' });
    await until(() => {
      expect(shown()).toContain('does not ask for an operating screen');
    });
    expect(shown('li')).toBe('screen downlink The downlink screen');
  });
});

describe('Send Command', () => {
  it('offers the commands in contact, and asks before a critical one', async () => {
    const { log, mission } = await boot();
    const context = TestBed.inject(ModuleManager).injectorFor({ contributors: ['mc.procedures'] });
    const items = () =>
      runInInjectionContext(context, () => sendCommandAction.menuItems?.([satellite]) ?? []);
    expect(items().map((i) => [i.label, i.disabled])).toEqual([['Not in contact', true]]);
    mission.station.set(station);
    expect(items().map((i) => i.label)).toEqual(['Ping', 'Reset…']);
    await items()[0]?.run();
    expect(mission.sent).toEqual(['system.ping']);
    const refused = items()[1]?.run();
    await press('Cancel');
    await refused;
    expect(mission.sent).toEqual(['system.ping']);
    const sent = items()[1]?.run();
    await press('OK');
    await sent;
    expect(mission.sent).toEqual(['system.ping', 'heater.reset']);
    expect(log().at(-1)).toBe('06:00:00  Sat 1 → Fine (South)');
  });
});

describe('Procedures', () => {
  const procedures = () => {
    const found = TestBed.inject(DefaultLookup).lookup(Procedures);
    if (!found) throw new Error('no procedures');
    return found;
  };

  it('opens and runs a file by its path, and tells when it waits for a decision', async () => {
    const { mission } = await boot({ '/p.procedure': 'confirm Go on?\nsend system.ping\n' });
    mission.station.set(station);
    expect(procedures().isOpen('/p.procedure')).toBe(false);
    await procedures().open('/p.procedure');
    expect(procedures().isOpen('/p.procedure')).toBe(true);
    const ended = procedures().start('/p.procedure', satellite);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(procedures().runs()[0]?.deciding()).toBe(true);
    }, PATIENT);
    await press('Go');
    await ended;
    expect(procedures().runs()[0]?.deciding()).toBe(false);
    expect(procedures().runs()[0]?.outcome()).toBe('done');
    await expect(procedures().open('/q.procedure')).rejects.toThrow('no procedure');
  });

  it('are found by name', async () => {
    await boot();
    const search = async (query: string) => {
      const groups = await TestBed.inject(QuickSearchService).search(query, {
        providers: ['mc.procedures'],
      });
      return groups[0]?.items ?? [];
    };
    expect(await search('')).toEqual([]);
    const [battery] = await search('battery');
    expect(battery?.title).toBe('Battery recovery');
    await battery?.run();
    expect(procedures().isOpen(battery?.id ?? '')).toBe(true);
  });
});
