import { TestBed } from '@angular/core/testing';
import { coreModule } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { ProgressIndicator } from './progress-indicator';
import { progressModule } from './progress-module';
import { ProgressService } from './progress-service';
import { isAbortError, TaskRunner } from './task-runner';
import { runInWorker } from './worker';

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

describe('ProgressService', () => {
  let service: ProgressService;

  beforeEach(async () => {
    const test = await createTestPlatform({ modules: [coreModule, uiModule, progressModule] });
    service = test.inject(ProgressService);
  });

  it('tracks a handle from start to finish', () => {
    const handle = service.createHandle('Indexing');
    expect(handle.state()).toBe('pending');
    expect(service.tasks()).toEqual([]);
    handle.start();
    expect(service.tasks()).toEqual([handle]);
    expect(handle.fraction()).toBeNull();
    handle.switchToDeterminate(4);
    handle.progress('Reading', 1);
    expect(handle.message()).toBe('Reading');
    expect(handle.fraction()).toBe(0.25);
    handle.progress(3);
    expect(handle.fraction()).toBe(0.75);
    handle.progress('Still reading');
    expect(handle.done()).toBe(3);
    handle.switchToIndeterminate();
    expect(handle.fraction()).toBeNull();
    handle.switchToDeterminate(0);
    expect(handle.fraction()).toBe(1);
    handle.start(10);
    expect(handle.total()).toBe(0);
    expect(handle.startedAt).toBeGreaterThan(0);
    expect(handle.cancel()).toBe(false);
    handle.finish();
    handle.finish();
    expect(handle.state()).toBe('finished');
    expect(service.tasks()).toEqual([]);
  });

  it('cancels cancellable handles', () => {
    let cancelled = 0;
    const handle = service.createHandle('Export', {
      cancellable: true,
      onCancel: () => cancelled++,
    });
    handle.start(5);
    expect(handle.cancel()).toBe(true);
    expect(handle.cancel()).toBe(false);
    expect(handle.signal.aborted).toBe(true);
    expect(isAbortError(handle.signal.reason)).toBe(true);
    expect(cancelled).toBe(1);
    expect(handle.state()).toBe('cancelled');
    handle.finish();
    expect(handle.state()).toBe('cancelled');
    expect(service.tasks()).toEqual([]);
  });

  it('runs work with a handle and finishes it even when the work fails', async () => {
    await expect(
      service.run(
        'Sum',
        (handle) => {
          expect(service.tasks()).toEqual([handle]);
          expect(handle.total()).toBe(2);
          return 3;
        },
        { units: 2 },
      ),
    ).resolves.toBe(3);
    await expect(service.run('Fail', () => Promise.reject(new Error('boom')))).rejects.toThrow(
      'boom',
    );
    expect(service.tasks()).toEqual([]);
  });

  it('shows the latest task in the status bar and lists all of them', async () => {
    const first = service.createHandle('First');
    first.start();
    const second = service.createHandle('Second', { cancellable: true });
    second.start(4);
    second.progress('Half way', 2);
    const fixture = TestBed.createComponent(ProgressIndicator);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const summary = el(host, '.summary');
    expect(summary.getAttribute('aria-label')).toBe('Second and 1 more task 50%');
    expect(summary.textContent).toContain('+1');
    expect(el(host, '.summary progress').getAttribute('value')).toBe('0.5');

    summary.click();
    await fixture.whenStable();
    expect(summary.getAttribute('aria-expanded')).toBe('true');
    const popup = el(document.body, '.cdk-overlay-pane [role="dialog"]');
    expect(popup.getAttribute('aria-label')).toBe('Running tasks');
    expect([...popup.querySelectorAll('li .name')].map((n) => n.textContent)).toEqual([
      'First',
      'Second',
    ]);
    expect(popup.textContent).toContain('Half way');
    expect(popup.textContent).toContain('50%');
    el(popup, 'button[aria-label="Cancel Second"]').click();
    await fixture.whenStable();
    expect(second.state()).toBe('cancelled');
    expect(summary.getAttribute('aria-label')).toBe('First');

    popup.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(summary.getAttribute('aria-expanded')).toBe('false');
    first.finish();
    await fixture.whenStable();
    expect(host.querySelector('.summary')).toBeNull();
    fixture.destroy();
  });
});

describe('TaskRunner', () => {
  it('runs tasks one at a time by default, in order', async () => {
    const runner = new TaskRunner();
    const order: string[] = [];
    const slow = (name: string, ms: number) => async () => {
      order.push(`start ${name}`);
      await tick(ms);
      order.push(`end ${name}`);
      return name;
    };
    const a = runner.post(slow('a', 20));
    const b = runner.post(slow('b', 1));
    expect(runner.pending()).toBe(1);
    expect(runner.running()).toBe(1);
    await expect(Promise.all([a.result, b.result])).resolves.toEqual(['a', 'b']);
    expect(order).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(a.state()).toBe('done');
    expect(runner.running()).toBe(0);
  });

  it('runs up to the concurrency limit at once and throttles starts', async () => {
    const runner = new TaskRunner({ concurrency: 2 });
    let peak = 0;
    let live = 0;
    const work = async () => {
      peak = Math.max(peak, ++live);
      await tick(10);
      live--;
    };
    await Promise.all([1, 2, 3, 4].map(() => runner.post(work).result));
    expect(peak).toBe(2);

    const throttled = new TaskRunner({ concurrency: 3, throttleMs: 25 });
    const starts: number[] = [];
    await Promise.all(
      [1, 2, 3].map(() => throttled.post(() => void starts.push(Date.now())).result),
    );
    expect((starts[2] ?? 0) - (starts[0] ?? 0)).toBeGreaterThanOrEqual(45);
  });

  it('cancels queued and running tasks', async () => {
    const runner = new TaskRunner();
    const seen: { signal?: AbortSignal } = {};
    const running = runner.post(async (signal) => {
      seen.signal = signal;
      await tick(20);
      return 'finished anyway';
    });
    let ran = false;
    const queued = runner.post(() => {
      ran = true;
    });
    queued.cancel();
    await expect(queued.result).rejects.toSatisfy(isAbortError);
    expect(queued.state()).toBe('cancelled');
    await tick();
    running.cancel();
    running.cancel();
    expect(seen.signal?.aborted).toBe(true);
    await expect(running.result).rejects.toSatisfy(isAbortError);
    await tick(30);
    expect(ran).toBe(false);
    expect(running.state()).toBe('cancelled');
  });

  it('follows an external signal, delays, failures and cancelAll', async () => {
    const runner = new TaskRunner({ concurrency: 2 });
    const aborted = new AbortController();
    aborted.abort();
    await expect(runner.post(() => 1, { signal: aborted.signal }).result).rejects.toSatisfy(
      isAbortError,
    );
    const later = new AbortController();
    const waiting = runner.post(() => tick(50), { signal: later.signal });
    later.abort();
    await expect(waiting.result).rejects.toSatisfy(isAbortError);

    const delayed = runner.post(() => 'late', { delayMs: 15 });
    expect(runner.pending()).toBe(0);
    await expect(delayed.result).resolves.toBe('late');

    const failing = runner.post(() => {
      throw new Error('nope');
    });
    await expect(failing.result).rejects.toThrow('nope');
    expect(failing.state()).toBe('failed');

    const one = runner.post(() => tick(30));
    const two = runner.post(() => tick(30));
    const three = runner.post(() => tick(30));
    runner.cancelAll();
    for (const task of [one, two, three]) {
      await expect(task.result).rejects.toSatisfy(isAbortError);
    }
    expect(runner.pending()).toBe(0);
  });

  it('debounces a scheduled task and cancels the previous run', async () => {
    const runner = new TaskRunner({ concurrency: 2 });
    const runs: AbortSignal[] = [];
    const task = runner.create(async (signal) => {
      runs.push(signal);
      await tick(20);
    });
    expect(task.state()).toBe('idle');
    task.schedule(10);
    task.schedule(10);
    expect(task.state()).toBe('queued');
    await tick(15);
    expect(runs).toHaveLength(1);
    expect(task.state()).toBe('running');
    task.schedule();
    expect(runs[0]?.aborted).toBe(true);
    await tick(5);
    expect(runs).toHaveLength(2);
    await tick(30);
    expect(task.state()).toBe('done');
    task.schedule(50);
    task.cancel();
    expect(task.state()).toBe('cancelled');
  });
});

describe('runInWorker', () => {
  const sources = new Map<string, string>();
  let revoke: ReturnType<typeof vi.spyOn>;

  /** Runs the generated worker source in-process, as a worker would. */
  class FakeWorker {
    static last: FakeWorker | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    terminated = false;

    constructor(readonly url: string) {
      FakeWorker.last = this;
    }

    postMessage(data: unknown): void {
      const scope: {
        onmessage?: (event: { data: unknown }) => Promise<void>;
        postMessage: (reply: unknown) => void;
      } = {
        postMessage: (reply) => {
          if (!this.terminated) this.onmessage?.(new MessageEvent('message', { data: reply }));
        },
      };
      // eslint-disable-next-line @typescript-eslint/no-implied-eval -- evaluates the generated worker source
      (new Function('self', sources.get(this.url) ?? '') as (self: unknown) => void)(scope);
      void Promise.resolve().then(() => scope.onmessage?.({ data }));
    }

    terminate(): void {
      this.terminated = true;
    }
  }

  class FakeBlob {
    constructor(readonly parts: readonly string[]) {}
  }

  beforeEach(() => {
    let created = 0;
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('Blob', FakeBlob);
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      const url = `blob:test/${String(++created)}`;
      sources.set(url, (blob as unknown as FakeBlob).parts.join(''));
      return url;
    });
    revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('runs a function in a worker and returns its result', async () => {
    await expect(runInWorker((a: number, b: number) => a * b, [6, 7])).resolves.toBe(42);
    expect(FakeWorker.last?.terminated).toBe(true);
    expect(revoke).toHaveBeenCalled();
    await expect(
      runInWorker(() => {
        throw new Error('bad input');
      }, []),
    ).rejects.toThrow('bad input');
  });

  it('terminates on abort', async () => {
    const controller = new AbortController();
    const result = runInWorker(() => new Promise(() => undefined), [], {
      signal: controller.signal,
    });
    controller.abort();
    await expect(result).rejects.toSatisfy(isAbortError);
    expect(FakeWorker.last?.terminated).toBe(true);
    const already = new AbortController();
    already.abort();
    await expect(runInWorker(() => 1, [], { signal: already.signal })).rejects.toSatisfy(
      isAbortError,
    );
  });

  it('reports worker errors', async () => {
    const result = runInWorker(() => 1, []);
    const worker = FakeWorker.last;
    worker?.onerror?.(new ErrorEvent('error', { message: 'Syntax error' }));
    await expect(result).rejects.toThrow('Syntax error');
    expect(worker?.terminated).toBe(true);
  });
});
