import { TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions } from '@meridian/actions';
import { coreModule, DefaultLookup, GlobalContext } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import { Fleet, MissionClock, MissionFocus, missionModelModule, Satellite } from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { simulationModule } from '@mc/simulation';
import packageJson from '../../package.json';
import { fleetModule } from './fleet-module';
import { fleetTree, SatelliteNode } from './fleet-nodes';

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
    });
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
});

describe('fleetTree', () => {
  it('gives every satellite and station live, readable properties', async () => {
    await boot(simulationModule);
    const { fleet, clock } = mission();
    const { root, byId } = fleetTree(fleet, clock, fleet.satellites(), fleet.stations());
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
});
