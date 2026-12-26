import { computed, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActionEnvironment,
  ActionService,
  actionsModule,
  provideMeridianActions,
} from '@meridian/actions';
import { coreModule, DefaultLookup, LogService, Lookups } from '@meridian/core';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { Fleet, MissionClock, missionModelModule, TelemetrySource } from '@mc/model';
import { orbitModule } from '@mc/orbit';
import packageJson from '../../package.json';
import { fasterAction, pauseAction, speedAction } from './clock-actions';
import { ClockWidget } from './clock-widget';
import { MISSION_START } from './simulation-clock';
import { simulationModule } from './simulation-module';

async function boot() {
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      missionModelModule,
      orbitModule,
      simulationModule,
    ],
    providers: [provideMeridianActions({ isMac: false })],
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
    await createTestPlatform({ modules: [coreModule, missionModelModule] });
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
});
