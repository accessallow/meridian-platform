import { TestBed } from '@angular/core/testing';
import { ActionService, actionsModule, provideMeridianActions } from '@meridian/actions';
import { coreModule, GlobalContext } from '@meridian/core';
import { dialogsModule } from '@meridian/dialogs';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { optionsModule } from '@meridian/options';
import { createTestPlatform, expectDescriptorMatchesPackage } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, WindowManager, windowsModule, Workspace } from '@meridian/windows';
import { fleetModule } from '@mc/fleet';
import { missionModelModule, Satellite } from '@mc/model';
import { orbitModule } from '@mc/orbit';
import { simulationModule } from '@mc/simulation';
import packageJson from '../../package.json';
import { globeModule } from './globe-module';

/** A view's code loads when it is first shown, which takes a while on a busy machine. */
const PATIENT = { timeout: 10_000 };
vi.setConfig({ testTimeout: 30_000 });

/** jsdom has neither a layout nor a canvas; the directives need the observer to exist. */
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
      globeModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  await TestBed.inject(WindowManager).restore();
  const fixture = TestBed.createComponent(Workspace);
  const host = fixture.nativeElement as HTMLElement;
  const find = (selector: string): HTMLElement => {
    const found = host.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Nothing matches ${selector}`);
    return found;
  };
  await vi.waitFor(async () => {
    await fixture.whenStable();
    find('mc-ground-track .satellite');
    find('mc-fleet-view [role="tree"]');
    find('mc-globe-view .bar');
  }, PATIENT);
  return { fixture, host, find };
}

const contextSatellite = () => TestBed.inject(GlobalContext).lookup.lookup(Satellite)?.name;
const pressed = (host: HTMLElement) =>
  [...host.querySelectorAll('mc-ground-track .satellite[aria-pressed="true"]')].map((b) =>
    b.getAttribute('aria-label'),
  );
const treeSelection = (host: HTMLElement) =>
  [...host.querySelectorAll('mc-fleet-view [role="treeitem"][aria-selected="true"]')].map((e) =>
    e.textContent.trim(),
  );

describe('globeModule', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('matches package.json', () => {
    expectDescriptorMatchesPackage(globeModule, packageJson);
  });

  it('says what to use instead when WebGL is missing', async () => {
    const { find } = await boot();
    expect(find('mc-globe-view p').textContent).toContain('Ground Track');
  });

  it('puts every view on the satellite chosen on the map', async () => {
    const { fixture, host, find } = await boot();
    find('mc-ground-track .satellite[aria-label="Heron 2"]').click();
    await fixture.whenStable();
    expect(pressed(host)).toEqual(['Heron 2']);
    expect(find('mc-ground-track .figures').textContent).toMatch(/° [NS] · .*° [EW] · \d+ km/);
    for (const view of ['mc-globe-view', 'mc-ground-track']) {
      expect((find(`${view} select`) as HTMLSelectElement).value).toBe('heron-2');
    }
    await TestBed.inject(WindowManager).open('mc.groundTrack');
    await fixture.whenStable();
    expect(contextSatellite()).toBe('Heron 2');
  });

  it('shows the selected satellite on the globe from its menu', async () => {
    const { fixture, host, find } = await boot();
    find('mc-ground-track .satellite[aria-label="Petrel 1"]').click();
    const windows = TestBed.inject(WindowManager);
    await windows.open('mc.groundTrack');
    await fixture.whenStable();
    await TestBed.inject(ActionService).perform('mc.globe.show');
    await fixture.whenStable();
    expect(contextSatellite()).toBe('Petrel 1');
    expect(pressed(host)).toEqual(['Petrel 1']);
    expect(treeSelection(host).length).toBeLessThanOrEqual(1);
  });
});
