import { TestBed } from '@angular/core/testing';
import {
  ActionService,
  actionsModule,
  provideMeridianActions,
  QuickSearchService,
} from '@meridian/actions';
import { coreModule, DefaultLookup } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { optionsModule } from '@meridian/options';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import { fleetModule } from '@mc/fleet';
import { Fleet, MissionFocus, missionModelModule } from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { simulationModule } from '@mc/simulation';
import packageJson from '../../package.json';
import { telemetryModule } from './telemetry-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

class NoResizeObserver {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
}

async function boot() {
  vi.stubGlobal('ResizeObserver', NoResizeObserver);
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      nodesModule,
      windowsModule,
      dialogsModule,
      explorerModule,
      optionsModule,
      missionModelModule,
      orbitModule,
      simulationModule,
      fleetModule,
      telemetryModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const windows = TestBed.inject(WindowManager);
  await windows.restore();
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  const find = (selector: string): HTMLElement => {
    const found = host.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Nothing matches ${selector}`);
    return found;
  };
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await fixture.whenStable();
      check();
    }, PATIENT);
  await until(() => {
    find('mc-values-view tbody');
    find('mc-charts-view mc-telemetry-chart');
  });
  const lookup = TestBed.inject(DefaultLookup);
  const focus = (id: string) => {
    const satellite = lookup
      .lookup(Fleet)
      ?.satellites()
      .find((s) => s.id === id);
    if (satellite) lookup.lookup(MissionFocus)?.select(satellite);
  };
  return { find, focus, host, until, windows };
}

const chartNames = (host: HTMLElement) =>
  [...host.querySelectorAll('mc-charts-view .name')].map((e) => e.textContent);

function choose(select: HTMLElement, value: string): void {
  (select as HTMLSelectElement).value = value;
  select.dispatchEvent(new Event('change'));
}

describe('telemetryModule', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('matches package.json', () => {
    expectDescriptorMatchesPackage(telemetryModule, packageJson);
  });

  it('lists every value of the satellite in focus, by subsystem', async () => {
    const { find, focus, host, until } = await boot();
    expect(find('mc-values-view caption').textContent).toContain('Kestrel 1');
    expect(host.querySelectorAll('mc-values-view tbody')).toHaveLength(7);
    expect(find('[data-point="power.charge"] .value').textContent).toBe('100.0 %');
    expect(find('[data-point="power.charge"] .state').textContent.trim()).toBe('Nominal');
    focus('heron-1');
    await until(() => {
      expect(find('mc-values-view caption').textContent).toContain('Heron 1');
      expect(find('mc-charts-view .bar strong').textContent).toBe('Heron 1');
    });
  });

  it('charts the key values, or one subsystem, over the chosen time', async () => {
    const { find, host, until } = await boot();
    expect(chartNames(host)).toContain('Battery charge');
    const [show, time] = [...host.querySelectorAll<HTMLElement>('mc-charts-view select')];
    if (!show || !time) throw new Error('no selects');
    choose(show, 'Attitude');
    choose(time, '100');
    await until(() => {
      expect(chartNames(host).slice(0, 2)).toEqual(['Pointing error', 'Wheel speed']);
      expect(chartNames(host)).toHaveLength(10);
      expect(chartNames(host)).not.toContain('Battery charge');
    });
    expect(find('mc-charts-view canvas').getAttribute('aria-label')).toMatch(
      /^Pointing error, last 100 minutes: now 0\.\d+ °, between 0\.\d+ ° and 0\.\d+ °$/,
    );
  });

  it('opens a chart in its own tab, once for each value', async () => {
    const { find, focus, host, until, windows } = await boot();
    find('[data-point="thermal.heater"] button').click();
    await until(() => {
      expect(find('mc-chart-view canvas').getAttribute('aria-label')).toBe(
        'Battery heater, last 100 minutes: now Off',
      );
    });
    expect(find('mc-chart-view .bar').textContent).toContain('Kestrel 1');
    // It stays on its satellite.
    focus('petrel-1');
    find('[data-point="thermal.heater"] button').click();
    await until(() => {
      expect(find('mc-values-view caption').textContent).toContain('Petrel 1');
    });
    find('[data-point="thermal.heater"] button').click();
    await until(() => {
      const titles = [...host.querySelectorAll('[role="tab"]')].map((t) => t.textContent.trim());
      expect(titles.filter((t) => t.includes('Battery heater'))).toEqual([
        'Kestrel 1 · Battery heater',
        'Petrel 1 · Battery heater',
      ]);
    });
    choose(find('mc-chart-view select'), '10');
    await windows.open('mc.chartView', { key: 'nobody/nothing' });
    await until(() => {
      expect(host.textContent).toContain('no longer available');
    });
  });

  it('opens a chart from a telemetry point in the Fleet view', async () => {
    const { find, host, until, windows } = await boot();
    await windows.open('mc.fleetView');
    const tree = () => find('mc-fleet-view [role="tree"]');
    const press = (key: string) =>
      tree().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await until(() => {
      expect(host.querySelector('[data-node="kestrel-1"][aria-selected="true"]')).not.toBeNull();
    });
    find('[data-node="kestrel-1"]').click();
    press('ArrowRight');
    await until(() => find('[data-node="Thermal"]'));
    find('[data-node="Thermal"]').click();
    press('ArrowRight');
    await until(() => find('[data-node="thermal.battery"]'));
    find('[data-node="thermal.battery"]').click();
    await until(() => {
      expect(
        host.querySelector('[data-node="thermal.battery"][aria-selected="true"]'),
      ).not.toBeNull();
    });
    await TestBed.inject(ActionService).perform('mc.telemetry.openChart');
    await until(() => {
      expect(find('mc-chart-view canvas').getAttribute('aria-label')).toContain(
        'Battery temperature',
      );
    });
  });

  it('finds telemetry points of the satellite in focus, and opens a chart', async () => {
    const { focus, windows } = await boot();
    focus('heron-1');
    const search = async (query: string) => {
      const groups = await TestBed.inject(QuickSearchService).search(query, {
        providers: ['mc.points'],
      });
      return groups[0]?.items ?? [];
    };
    expect(await search('')).toEqual([]);
    expect((await search('thermal')).map((i) => i.title)).toContain('Payload temperature');
    const [voltage] = await search('bus voltage');
    expect(voltage?.detail).toMatch(/^Heron 1 · [\d.]+ V$/);
    await voltage?.run();
    expect(windows.isOpen('mc.chartView:heron-1/power.voltage')).toBe(true);
  });
});
