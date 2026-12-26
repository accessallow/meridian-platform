import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions, QuickSearchService } from '@meridian/actions';
import { coreModule, DefaultLookup, defineModule, GlobalContext, service } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { Node, nodesModule } from '@meridian/nodes';
import { optionsModule } from '@meridian/options';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import {
  AlarmLog,
  Condition,
  Fleet,
  MissionClock,
  MissionFocus,
  missionModelModule,
  Satellite,
  TelemetryChannel,
  TelemetrySource,
} from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { simulationModule } from '@mc/simulation';
import packageJson from '../../package.json';
import { fleetModule } from './fleet-module';
import { fleetTree, SatelliteNode } from './fleet-nodes';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

async function boot(...data: (typeof simulationModule)[]) {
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
      ...data,
      fleetModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  await TestBed.inject(WindowManager).restore();
  await TestBed.inject(WindowManager).open('mc.fleetView');
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await fixture.whenStable();
      check();
    }, PATIENT);
  await until(() => {
    expect(host.querySelector('mc-fleet-view')).not.toBeNull();
  });
  return { host, until };
}

const selected = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="treeitem"][aria-selected="true"]')].map((e) =>
    e.getAttribute('data-node'),
  );

function mission() {
  const lookup = TestBed.inject(DefaultLookup);
  const fleet = lookup.lookup(Fleet);
  const clock = lookup.lookup(MissionClock);
  const focus = lookup.lookup(MissionFocus);
  if (!fleet || !clock || !focus) throw new Error('the mission is not complete');
  const satellite = (id: string): Satellite => {
    const found = fleet.satellites().find((s) => s.id === id);
    if (!found) throw new Error(`no satellite ${id}`);
    return found;
  };
  return { fleet, clock, focus, satellite };
}

describe('fleetModule', () => {
  it('matches package.json', () => {
    expectDescriptorMatchesPackage(fleetModule, packageJson);
  });

  it('says so when nothing provides a fleet', async () => {
    const { host } = await boot();
    expect(host.querySelector('.empty')?.textContent).toContain('No fleet is available');
  });

  it('starts on the first satellite, with its node in view', async () => {
    const { host, until } = await boot(simulationModule);
    expect(mission().focus.satellite()?.id).toBe('kestrel-1');
    await until(() => {
      expect(selected(host)).toEqual(['kestrel-1']);
    });
  });

  it('follows the focus, and the focus follows its selection', async () => {
    const { host, until } = await boot(simulationModule);
    const { focus, satellite } = mission();
    focus.select(satellite('heron-1'));
    await until(() => {
      expect(selected(host)).toEqual(['heron-1']);
    });
    host.querySelector<HTMLElement>('[data-node="petrel-1"]')?.click();
    await until(() => {
      expect(focus.satellite()?.id).toBe('petrel-1');
    });
    expect(TestBed.inject(GlobalContext).lookup.lookup(Satellite)?.id).toBe('petrel-1');
  });

  it('keeps the focus while something else is selected', async () => {
    const { host, until } = await boot(simulationModule);
    const { focus, satellite } = mission();
    focus.select(satellite('heron-1'));
    await until(() => {
      expect(selected(host)).toEqual(['heron-1']);
    });
    [...host.querySelectorAll<HTMLElement>('[role="treeitem"]')]
      .find((e) => e.textContent.includes('Ground stations'))
      ?.click();
    await until(() => {
      expect(selected(host)).not.toContain('heron-1');
    });
    expect(TestBed.inject(GlobalContext).lookup.lookup(Satellite)).toBeNull();
    expect(focus.satellite()?.id).toBe('heron-1');
  });

  it('lists the positions as a table, and remembers that', async () => {
    const { host, until } = await boot(simulationModule);
    host.querySelector<HTMLElement>('.bar button')?.click();
    await until(() => {
      const table = host.querySelector('mp-outline-view')?.textContent ?? '';
      expect(table).toContain('Heron 2');
      expect(table).toMatch(/\d+ km/);
    });
  });

  it('shows the parts of a satellite, and stays on the part that is selected', async () => {
    const { host, until } = await boot(simulationModule);
    const { focus, satellite } = mission();
    focus.select(satellite('heron-1'));
    await until(() => {
      expect(selected(host)).toEqual(['heron-1']);
    });
    const open = async (name: string, child: string) => {
      host.querySelector<HTMLElement>(`[data-node="${name}"]`)?.click();
      const key = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true });
      host.querySelector('[role="tree"]')?.dispatchEvent(key);
      await until(() => {
        expect(host.querySelector(`[data-node="${child}"]`)).not.toBeNull();
      });
    };
    await open('kestrel-2', 'Power');
    await open('Power', 'power.charge');
    host.querySelector<HTMLElement>('[data-node="power.charge"]')?.click();
    await until(() => {
      expect(focus.satellite()?.id).toBe('kestrel-2');
      expect(selected(host)).toEqual(['power.charge']);
    });
    const channel = TestBed.inject(GlobalContext).lookup.lookup(TelemetryChannel);
    expect(channel?.point.name).toBe('Battery charge');
  });

  it('keeps open what the operator opened, while the mission goes on', async () => {
    const { host, until } = await boot(simulationModule);
    const item = (name: string) =>
      [...host.querySelectorAll<HTMLElement>('[role="treeitem"]')].find((e) =>
        e.textContent.includes(name),
      );
    await until(() => {
      expect(item('Ground stations')).toBeDefined();
    });
    const before = item('Kestrel 2');
    item('Ground stations')?.click();
    item('Ground stations')
      ?.closest('[role="tree"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await until(() => {
      expect(item('Northlight')).toBeDefined();
    });
    // Longer than it takes to save the layout, and several samples of telemetry.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await until(() => {
      expect(item('Ground stations')?.getAttribute('aria-expanded')).toBe('true');
    });
    expect(item('Northlight')).toBeDefined();
    expect(item('Kestrel 2')).toBe(before);
  });

  it('marks a satellite that has an alarm', async () => {
    const condition = signal<Condition>('nominal');
    const log = {
      all: signal([]),
      open: signal([]),
      condition: (id: string) => (id === 'heron-1' ? condition() : 'nominal'),
      acknowledge: () => undefined,
      show: () => undefined,
      shelve: () => undefined,
    } satisfies AlarmLog;
    const alarms = defineModule({
      id: 'test.alarms',
      displayName: 'Alarms',
      version: '1.0.0',
      services: [service({ id: 'test.alarms', token: AlarmLog, useValue: log })],
    });
    const { host, until } = await boot(simulationModule, alarms);
    const icon = () =>
      host.querySelector<HTMLElement>('[data-node="heron-1"] mp-node-label mp-icon')?.dataset[
        'icon'
      ];
    await until(() => {
      expect(icon()).toBe('mc-satellite');
    });
    condition.set('alarm');
    await until(() => {
      expect(icon()).toBe('mc-satellite-alarm');
      expect(host.querySelector('[data-node="heron-1"][title^="Alarm. "]')).not.toBeNull();
    });
  });
});

describe('fleetTree', () => {
  it('gives every satellite and station live, readable properties', async () => {
    await boot(simulationModule);
    const { fleet, clock } = mission();
    const { root, byId } = fleetTree(
      fleet,
      { clock, telemetry: null, alarms: null },
      fleet.satellites(),
      fleet.stations(),
    );
    expect(root.displayName()).toBe(fleet.operator);
    expect(byId.size).toBe(fleet.satellites().length);
    const node = byId.get('kestrel-1');
    const values = Object.fromEntries(
      (node?.propertySets() ?? []).flatMap((set) =>
        set.properties.map((p) => [p.id, String(p.value())]),
      ),
    );
    expect(values['latitude']).toMatch(/^\d+\.\d° [NS]$/);
    expect(values['speed']).toMatch(/^7\.\d\d km\/s$/);
    expect(['Sunlight', 'Eclipse']).toContain(values['light']);
    expect(Object.values(values)).not.toContain('Unknown');
    expect(node).toBeInstanceOf(SatelliteNode);
  });

  it('describes a telemetry point with its limits', async () => {
    await boot(simulationModule);
    const { fleet, clock } = mission();
    const telemetry = TestBed.inject(DefaultLookup).lookup(TelemetrySource);
    const sources = { clock, telemetry, alarms: null };
    const { byId } = fleetTree(fleet, sources, fleet.satellites(), fleet.stations());
    const point = (subsystem: string, id: string) => {
      const children = (node: Node | undefined) => {
        node?.children.load();
        return node?.children.nodes() ?? [];
      };
      const parent = children(byId.get('kestrel-1')).find((n) => n.name() === subsystem);
      const node = children(parent).find((n) => n.name() === id);
      return (node?.propertySets() ?? []).flatMap((s) => s.properties.map((p) => p.value()));
    };
    expect(point('Power', 'power.charge')).toEqual([
      '100.0 %',
      'Nominal',
      'below 65.0 %',
      'below 55.0 %',
    ]);
    expect(point('Attitude', 'attitude.wheel').slice(2)).toEqual([
      'below -4000 rpm, above 4000 rpm',
      'below -4500 rpm, above 4500 rpm',
    ]);
    expect(point('Communications', 'comms.signal').at(-1)).toBe('None');
    expect(point('Thermal', 'thermal.heater')).toEqual(['Off', 'Nominal']);
  });

  it('finds satellites by name and payload, and goes to the one chosen', async () => {
    const { host, until } = await boot(simulationModule);
    const search = async (query: string) => {
      const groups = await TestBed.inject(QuickSearchService).search(query, {
        providers: ['mc.satellites'],
      });
      return groups[0]?.items ?? [];
    };
    expect(await search(' ')).toEqual([]);
    const [petrel] = await search('petrel');
    expect(petrel?.title).toBe('Petrel 1');
    expect((await search(petrel?.detail ?? '')).map((i) => i.title)).toContain('Petrel 1');
    await petrel?.run();
    expect(mission().focus.satellite()?.id).toBe('petrel-1');
    await until(() => {
      expect(selected(host)).toEqual(['petrel-1']);
    });
  });
});
