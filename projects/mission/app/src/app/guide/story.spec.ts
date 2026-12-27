import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import {
  AbstractLookup,
  coreModule,
  defineModule,
  GlobalContext,
  InstanceContent,
  ModuleManager,
  service,
} from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  provideMeridianWindows,
  registerViews,
  WindowManager,
  windowsModule,
} from '@meridian/windows';
import {
  Alarm,
  AlarmLog,
  ClockRate,
  Condition,
  Fleet,
  MissionClock,
  missionModelModule,
  Pass,
  PassPlan,
  ProcedureProgress,
  Procedures,
  RunOutcome,
  Satellite,
  TelemetrySource,
} from '@mc/model';
import { GuideView } from './guide-view';
import { GUIDE_VIEW, RECOVERY, Story } from './story';

const MINUTE = 60_000;
const kestrel = { id: 'kestrel-1', name: 'Kestrel 1' } as Satellite;

/** A mission that a test moves by hand. */
class Mission {
  readonly time = signal(0);
  readonly rate = signal<ClockRate>(1);
  readonly paused = signal(true);
  readonly heater = signal(1);
  readonly condition = signal<Condition>('nominal');
  readonly alarms = signal<readonly Alarm[]>([]);
  readonly runs = signal<readonly ProcedureProgress[]>([]);
  readonly opened = signal<string | null>(null);
  readonly outcome = signal<RunOutcome>('running');
  readonly deciding = signal(false);
  readonly nextPass = signal(4 * MINUTE);
  readonly shown: Alarm[] = [];
  readonly alarm = {
    satellite: kestrel,
    point: { id: 'power.charge' },
    severity: signal('alarm'),
    clearedAt: signal<number | null>(null),
  };

  raise(): void {
    this.condition.set('alarm');
    this.alarms.set([this.alarm as unknown as Alarm]);
  }

  readonly services = [
    service({
      id: 'test.clock',
      token: MissionClock,
      useValue: {
        time: this.time,
        rate: this.rate,
        paused: this.paused,
        now: () => this.time(),
        setRate: (rate) => {
          this.rate.set(rate);
        },
        setPaused: (paused) => {
          this.paused.set(paused);
        },
      },
    }),
    service({
      id: 'test.fleet',
      token: Fleet,
      useValue: { satellites: signal([kestrel]) } as unknown as Fleet,
    }),
    service({
      id: 'test.telemetry',
      token: TelemetrySource,
      useValue: { value: () => this.heater() } as unknown as TelemetrySource,
    }),
    service({
      id: 'test.alarms',
      token: AlarmLog,
      useValue: {
        all: this.alarms,
        open: this.alarms,
        condition: () => this.condition(),
        show: (alarm: Alarm) => this.shown.push(alarm),
      } as unknown as AlarmLog,
    }),
    service({
      id: 'test.passes',
      token: PassPlan,
      useValue: {
        upcoming: () => [{ satellite: kestrel, start: this.nextPass() } as Pass],
      } as unknown as PassPlan,
    }),
    service({
      id: 'test.procedures',
      token: Procedures,
      useValue: {
        runs: this.runs,
        isOpen: (path) => this.opened() === path,
        open: (path) => {
          this.opened.set(path);
          return Promise.resolve();
        },
        start: (_, satellite) => {
          const { outcome, deciding } = this;
          outcome.set('running');
          this.runs.set([{ satellite, outcome, deciding }]);
          return Promise.resolve();
        },
      },
    }),
  ];
}

async function boot() {
  const mission = new Mission();
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      windowsModule,
      dialogsModule,
      missionModelModule,
      defineModule({
        id: 'test.mission',
        displayName: 'Mission',
        version: '1.0.0',
        services: mission.services,
        layer: registerViews({
          id: GUIDE_VIEW,
          component: () => GuideView,
          mode: 'navigator',
          displayName: 'Guide',
        }),
      }),
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows(), Story],
  });
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  await windows.open(GUIDE_VIEW);
  const fixture = TestBed.createComponent(GuideView);
  const host = fixture.nativeElement as HTMLElement;
  await fixture.whenStable();
  const press = async (label: string) => {
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
    if (!button) throw new Error(`no button ${label} in ${host.textContent}`);
    button.click();
    await fixture.whenStable();
  };
  const now = () => host.querySelector('[aria-current="step"]')?.textContent.trim() ?? null;
  return { fixture, host, mission, now, press, story: TestBed.inject(Story), windows };
}

function selectAlarm(mission: Mission): void {
  const content = new InstanceContent();
  content.add(mission.alarms()[0] as object, Alarm);
  TestBed.inject(GlobalContext).setActiveLookup(new AbstractLookup(content));
}

describe('Story', () => {
  it('follows the mission from step to step, and runs the clock to suit', async () => {
    const { fixture, host, mission, now, press, story } = await boot();
    expect(host.querySelector('h2')?.textContent).toBe('Your shift begins');
    expect(mission.rate()).toBe(1);

    await press('Start the Story');
    expect(now()).toContain('A quiet shift');
    expect([mission.paused(), mission.rate()]).toEqual([false, 60]);

    mission.raise();
    await fixture.whenStable();
    expect(now()).toContain('Something is wrong');
    expect(mission.rate()).toBe(1);

    await press('Show the Alarm');
    expect(mission.shown).toEqual(mission.alarms());
    selectAlarm(mission);
    await fixture.whenStable();
    expect(now()).toContain('Find out why');

    await press('Open the Procedure');
    expect(mission.opened()).toBe(RECOVERY);
    expect(now()).toContain('Repair it');
    expect(mission.rate()).toBe(1);

    await press('Run It');
    expect(mission.rate()).toBe(10);
    mission.nextPass.set(50 * MINUTE);
    await fixture.whenStable();
    expect(mission.rate()).toBe(60);
    mission.deciding.set(true);
    await fixture.whenStable();
    expect(mission.rate()).toBe(1);

    mission.deciding.set(false);
    mission.heater.set(0);
    await fixture.whenStable();
    expect(now()).toContain('Back to normal');
    expect(mission.rate()).toBe(60);
    expect(host.querySelectorAll('li.past')).toHaveLength(4);

    mission.outcome.set('done');
    mission.condition.set('nominal');
    await fixture.whenStable();
    expect(mission.rate()).toBe(1);
    const perform = vi.spyOn(TestBed.inject(ActionService), 'perform').mockResolvedValue(true);
    await press('Acknowledge the Alarms');
    expect(perform).toHaveBeenCalledWith('mc.alarms.acknowledgeAll');
    mission.alarms.set([]);
    await fixture.whenStable();
    expect(now()).toContain('Something new');
    await press('Open the Plugin Manager');
    expect(perform).toHaveBeenCalledWith('meridian.plugins.show');
    const modules = TestBed.inject(ModuleManager);
    modules.install(
      defineModule({
        id: 'mc.debris',
        displayName: 'Debris Watch',
        version: '0.1.0',
        layer: registerViews({
          id: 'mc.debris.approaches',
          component: () => GuideView,
          mode: 'output',
          displayName: 'Close Approaches',
        }),
      }),
    );
    await modules.enable('mc.debris');
    await fixture.whenStable();
    expect(story.stage()).toBe('done');
    const open = vi.spyOn(TestBed.inject(WindowManager), 'open').mockResolvedValue(null);
    await press('Close Approaches');
    expect(open).toHaveBeenCalledWith('mc.debris.approaches');
    await press('Search');
    expect(perform).toHaveBeenCalledWith('meridian.shell.quickSearch');
  });

  it('takes the steps that the operator already took', async () => {
    const { fixture, mission, press, story } = await boot();
    mission.raise();
    selectAlarm(mission);
    mission.heater.set(0);
    mission.opened.set(RECOVERY);
    await press('Start the Story');
    await fixture.whenStable();
    expect(story.stage()).toBe('recover');
  });

  it('ends without the plugin for someone who does not want it', async () => {
    const { fixture, host, mission, press, story } = await boot();
    mission.raise();
    mission.heater.set(0);
    mission.opened.set(RECOVERY);
    selectAlarm(mission);
    await press('Start the Story');
    mission.alarms.set([]);
    await fixture.whenStable();
    expect(story.stage()).toBe('extend');
    await press('Skip This');
    expect(story.stage()).toBe('done');
    expect(host.textContent).not.toContain('Close Approaches');
  });

  it('says so when a run ended early, and lets the operator run it again', async () => {
    const { fixture, host, mission, press } = await boot();
    mission.raise();
    selectAlarm(mission);
    mission.opened.set(RECOVERY);
    await press('Start the Story');
    await press('Run It');
    mission.outcome.set('failed');
    await fixture.whenStable();
    expect(host.querySelector('[role="status"]')?.textContent).toContain('ended early');
    expect(mission.rate()).toBe(1);
    await press('Run It');
    expect(mission.outcome()).toBe('running');
  });

  it('leaves the clock alone when nobody sees the Guide, or the operator leaves', async () => {
    const { fixture, mission, press, story, windows } = await boot();
    await press('Start the Story');
    await windows.close(GUIDE_VIEW);
    mission.rate.set(10);
    mission.raise();
    await fixture.whenStable();
    expect(story.stage()).toBe('notice');
    expect(mission.rate()).toBe(10);
    await press('Leave the Story');
    expect(story.stage()).toBe('ready');
    expect(mission.rate()).toBe(1);
  });

  it('offers a new shift when the fault is already over', async () => {
    const { fixture, host, mission } = await boot();
    mission.raise();
    mission.alarm.clearedAt.set(5);
    await fixture.whenStable();
    expect(host.textContent).toContain('it is over');
    expect(host.querySelector('button')?.textContent).toContain('Begin a New Shift');
  });
});
