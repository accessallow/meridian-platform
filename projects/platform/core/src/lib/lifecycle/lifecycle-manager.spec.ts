import { createTestPlatform } from '@meridian/testing';
import { defineModule, ModuleDescriptor } from '../module/module-descriptor';
import { ExitGuard, UnloadTarget } from './lifecycle-manager';

function guardModule(guard: ExitGuard, extra: Partial<ModuleDescriptor> = {}) {
  return defineModule({
    id: 'test.guard',
    displayName: 'Guard',
    version: '1.0.0',
    services: [{ token: ExitGuard, useValue: guard }],
    ...extra,
  });
}

function fakeWindow() {
  let listener: ((event: BeforeUnloadEvent) => void) | null = null;
  const target: UnloadTarget = {
    addEventListener: ((_type: string, l: (event: BeforeUnloadEvent) => void) => {
      listener = l;
    }) as UnloadTarget['addEventListener'],
    removeEventListener: (() => {
      listener = null;
    }) as UnloadTarget['removeEventListener'],
  };
  const unload = () => {
    const event = { preventDefault: vi.fn() };
    listener?.(event as unknown as BeforeUnloadEvent);
    return event.preventDefault.mock.calls.length > 0;
  };
  return { target, unload, listening: () => listener !== null };
}

describe('LifecycleManager', () => {
  it('exits when nothing vetoes: disables all modules and calls the exit handler', async () => {
    const deactivate = vi.fn();
    const onExit = vi.fn();
    const { lifecycle, modules } = await createTestPlatform({
      onExit,
      modules: [defineModule({ id: 'a', displayName: 'a', version: '1.0.0', deactivate })],
    });

    expect(await lifecycle.exit()).toBe(true);
    expect(deactivate).toHaveBeenCalled();
    expect(modules.enabled()).toEqual([]);
    expect(onExit).toHaveBeenCalled();
    expect(lifecycle.exited()).toBe(true);
    expect(await lifecycle.exit()).toBe(false);
  });

  it('lets a module veto the exit through canExit', async () => {
    const { lifecycle, modules } = await createTestPlatform({
      modules: [
        defineModule({
          id: 'a',
          displayName: 'a',
          version: '1.0.0',
          canExit: () => Promise.resolve(false),
        }),
      ],
    });
    expect(await lifecycle.exit()).toBe(false);
    expect(modules.enabled()).toEqual(['a']);
    expect(lifecycle.exiting()).toBe(false);
  });

  it('lets an exit guard veto the exit, after the modules agreed', async () => {
    const canExit = vi.fn(() => false);
    const { lifecycle, modules } = await createTestPlatform({
      modules: [guardModule({ canExit })],
    });
    expect(await lifecycle.exit()).toBe(false);
    expect(canExit).toHaveBeenCalled();
    expect(modules.isEnabled('test.guard')).toBe(true);
  });

  it('ignores a second exit request while one is being negotiated', async () => {
    let answer: (value: boolean) => void = () => undefined;
    const { lifecycle } = await createTestPlatform({
      modules: [
        guardModule({ canExit: () => new Promise<boolean>((resolve) => (answer = resolve)) }),
      ],
    });
    const first = lifecycle.exit();
    await vi.waitFor(() => {
      expect(lifecycle.exiting()).toBe(true);
    });
    expect(await lifecycle.exit()).toBe(false);
    answer(true);
    expect(await first).toBe(true);
  });

  it('reports unsaved changes from exit guards', async () => {
    let dirty = false;
    const { lifecycle } = await createTestPlatform({
      modules: [
        guardModule({ canExit: () => true, hasUnsavedChanges: () => dirty }),
        defineModule({
          id: 'other',
          displayName: 'o',
          version: '1.0.0',
          services: [{ token: ExitGuard, useValue: { canExit: () => true } }],
        }),
      ],
    });
    expect(lifecycle.hasUnsavedChanges()).toBe(false);
    dirty = true;
    expect(lifecycle.hasUnsavedChanges()).toBe(true);
  });

  it('asks the browser to confirm leaving while there are unsaved changes', async () => {
    let dirty = true;
    const { lifecycle } = await createTestPlatform({
      modules: [guardModule({ canExit: () => true, hasUnsavedChanges: () => dirty })],
    });
    const window = fakeWindow();
    const remove = lifecycle.installUnloadGuard(window.target);

    expect(window.unload()).toBe(true);
    dirty = false;
    expect(window.unload()).toBe(false);

    remove();
    expect(window.listening()).toBe(false);
  });

  it('does not block unloading after a successful exit', async () => {
    const { lifecycle } = await createTestPlatform({
      modules: [guardModule({ canExit: () => true, hasUnsavedChanges: () => true })],
    });
    const window = fakeWindow();
    lifecycle.installUnloadGuard(window.target);
    await lifecycle.exit();
    expect(window.unload()).toBe(false);
  });
});
