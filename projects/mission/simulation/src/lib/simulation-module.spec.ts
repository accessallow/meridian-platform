import { computed, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionEnvironment,
  ActionService,
  actionsModule,
  provideMeridianActions,
} from '@meridian/actions';
import { coreModule, DefaultLookup, LogService, Lookups, PreferencesService } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { optionsModule, OptionsService } from '@meridian/options';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import {
  conditionOf,
  Fleet,
  formatValue,
  MissionClock,
  missionModelModule,
  TelemetrySource,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import packageJson from '../../package.json';
import { fasterAction, pauseAction, speedAction } from './clock-actions';
import { ClockWidget } from './clock-widget';
import { MISSION_START } from './simulation-clock';
import { limitsProblem, SimulationSettings } from './simulation-settings';
import { simulationModule } from './simulation-module';

async function boot() {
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
      simulationModule,
    ],
    providers: [
      provideMeridianActions({ isMac: false }),
      provideMeridianWindows(),
      // For the clock widget, which the tests render outside its module.
      SimulationSettings,
    ],
  });
  const clock = TestBed.inject(DefaultLookup).lookup(MissionClock);
  if (!clock) throw new Error('no clock');
  return { clock, actions: TestBed.inject(ActionService) };
}

function environment(): ActionEnvironment {
  return {
    injector: TestBed.inject(Injector),
    context: Lookups.empty(),
    logger: TestBed.inject(LogService).forSource('test'),
  };
}

/** Panels load when they are first shown. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

describe('simulationModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(simulationModule, packageJson);
  });

  it('provides a fleet with unique ids and valid places', async () => {
    await boot();
    const fleet = TestBed.inject(DefaultLookup).lookup(Fleet);
    const satellites = fleet?.satellites() ?? [];
    const stations = fleet?.stations() ?? [];
    expect(satellites).toHaveLength(6);
    expect(new Set([...satellites, ...stations].map((x) => x.id)).size).toBe(11);
    for (const s of stations) {
      expect(Math.abs(s.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(s.longitude)).toBeLessThanOrEqual(180);
    }
  });

  it('pauses, and cycles through the speeds', async () => {
    const { clock, actions } = await boot();
    await actions.perform('mc.simulation.pause');
    expect(clock.paused()).toBe(true);
    await actions.perform('mc.simulation.pause');
    expect(clock.paused()).toBe(false);
    const rates: number[] = [];
    for (let i = 0; i < 3; i++) {
      await actions.perform('mc.simulation.faster');
      rates.push(clock.rate());
    }
    expect(rates).toEqual([10, 60, 1]);
  });

  it('offers every speed in a menu, with the present one checked', async () => {
    const { clock } = await boot();
    const items = () => TestBed.runInInjectionContext(() => speedAction.menuItems?.([]) ?? []);
    expect(items().map((i) => [i.label, i.checked])).toEqual([
      ['Real time', true],
      ['10 times faster', false],
      ['60 times faster', false],
    ]);
    await items()[2]?.run();
    expect(clock.rate()).toBe(60);
    expect(items()[2]?.checked).toBe(true);
  });

  it('does nothing when no module provides a clock', async () => {
    await createTestPlatform({
      modules: [coreModule, missionModelModule],
      providers: [SimulationSettings],
    });
    TestBed.runInInjectionContext(() => {
      expect(pauseAction.checked?.([])).toBe(false);
      expect(speedAction.menuItems?.([]).some((i) => i.checked)).toBe(false);
      for (const action of [pauseAction, speedAction, fasterAction]) {
        expect(() => action.perform([], environment())).not.toThrow();
      }
    });
    const fixture = TestBed.createComponent(ClockWidget);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent.trim()).toBe('');
  });

  it('moves the telemetry on with the clock, and tells who reads it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    try {
      const { clock } = await boot();
      const telemetry = TestBed.inject(DefaultLookup).lookup(TelemetrySource);
      if (!telemetry) throw new Error('no telemetry');
      TestBed.tick();
      const charge = computed(() => telemetry.value('kestrel-1', 'power.charge'));
      const before = charge();
      expect(telemetry.updated()).toBe(MISSION_START);
      clock.setRate(60);
      vi.advanceTimersByTime(20_000);
      TestBed.tick();
      expect(telemetry.updated()).toBe(MISSION_START + 20 * 60_000);
      expect(charge()).toBeLessThan(before - 20);
      const { times } = telemetry.samples('kestrel-1', 'power.charge', MISSION_START, Infinity);
      expect(times).toHaveLength(600);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the time and the state of the clock in the status bar', async () => {
    const { clock } = await boot();
    clock.setPaused(true);
    const fixture = TestBed.createComponent(ClockWidget);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const day = new Date(MISSION_START).toISOString().slice(0, 10);
    expect(host.textContent).toContain(day);
    expect(host.textContent).toContain('Paused');
    clock.setPaused(false);
    clock.setRate(60);
    await fixture.whenStable();
    expect(host.textContent).toContain('×60');
  });

  it('takes limits only in their order, and falls back to the standard ones', () => {
    expect(limitsProblem({ alarmLow: 1, warningLow: 2, warningHigh: 3, alarmHigh: 4 })).toBeNull();
    expect(limitsProblem({ warningLow: 5, warningHigh: 3 })).toContain('must not be lower');
    expect(limitsProblem({ warningLow: NaN })).toBe('Enter a number.');
  });

  describe('options', () => {
    async function options(panel: string) {
      const platform = await boot();
      const telemetry = TestBed.inject(DefaultLookup).lookup(TelemetrySource);
      const point = (id: string) => {
        const found = telemetry?.points.find((p) => p.id === id);
        if (!found) throw new Error(`no point ${id}`);
        return found;
      };
      await TestBed.inject(OptionsService).show(`mission/${panel}`);
      const until = (check: () => void) =>
        vi.waitFor(() => {
          TestBed.tick();
          check();
        }, PATIENT);
      const press = (text: string) => {
        const buttons = [...document.querySelectorAll<HTMLButtonElement>('button')];
        buttons.find((b) => b.textContent.trim() === text)?.click();
        TestBed.tick();
      };
      return { ...platform, point, until, press };
    }

    it('shows temperatures in another unit, and the day of the year', async () => {
      const { clock, point, until, press } = await options('units');
      clock.setPaused(true);
      const radios = () => [
        ...document.querySelectorAll<HTMLInputElement>('mc-units-options input'),
      ];
      await until(() => {
        expect(radios()).toHaveLength(4);
      });
      expect(formatValue(point('thermal.battery'), 20)).toBe('20.0 °C');
      radios()[1]?.click();
      radios()[3]?.click();
      press('OK');
      await until(() => {
        expect(formatValue(point('thermal.battery'), 20)).toBe('68.0 °F');
      });
      expect(formatValue(point('power.charge'), 20)).toBe('20.0 %');
      const fixture = TestBed.createComponent(ClockWidget);
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        // The clock ran until the test had stopped it.
        `2027-015 ${new Date(clock.time()).toISOString().slice(11, 19)}`,
      );
    });

    it('changes limits, but not to something that makes no sense', async () => {
      const { point, until, press } = await options('limits');
      const field = (name: string) => {
        const found = document.querySelector<HTMLInputElement>(`[aria-label="${name}"]`);
        if (!found) throw new Error(`no field ${name}`);
        return found;
      };
      const type = (name: string, value: string) => {
        field(name).value = value;
        field(name).dispatchEvent(new Event('input'));
        TestBed.tick();
      };
      await until(() => {
        expect(field('Battery charge, Alarm below').value).toBe('55');
      });
      const charge = point('power.charge');
      expect(conditionOf(charge, 70)).toBe('nominal');
      type('Battery charge, Alarm below', '90');
      expect(document.querySelector('.problem')?.textContent).toContain(
        'Battery charge: Each limit',
      );
      expect(field('Battery charge, Alarm below').getAttribute('aria-invalid')).toBe('true');
      type('Battery charge, Alarm below', '');
      expect(document.querySelector('.problem')?.textContent).toContain('Enter a number');
      type('Battery charge, Alarm below', '75,5');
      type('Battery charge, Warning below', '80');
      press('Apply');
      await until(() => {
        expect(conditionOf(charge, 70)).toBe('alarm');
      });
      expect(conditionOf(charge, 78)).toBe('warning');
      press('Standard Limits');
      press('OK');
      await until(() => {
        expect(charge.limits).toEqual({ warningLow: 65, alarmLow: 55 });
      });
    });

    it('ignores stored limits that make no sense', async () => {
      const { point, until } = await options('limits');
      const preferences = TestBed.inject(PreferencesService).forModule('mc.simulation');
      preferences
        .get<unknown>('limits', null)
        .set({ 'power.charge': { alarmLow: 99, warningLow: 'x' } });
      await until(() => {
        expect(point('power.charge').limits).toEqual({ warningLow: 65, alarmLow: 55 });
      });
      preferences.get<unknown>('limits', null).set('nonsense');
      expect(point('power.charge').limits).toEqual({ warningLow: 65, alarmLow: 55 });
    });
  });
});
