import { Signal, signal, untracked, WritableSignal } from '@angular/core';

/** Where a posted task is. */
export type TaskState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

/** Options of a {@link TaskRunner}. */
export interface TaskRunnerOptions {
  /** How many tasks run at the same time. Default 1. */
  readonly concurrency?: number;
  /** The minimum time between two task starts, in milliseconds. Default 0. */
  readonly throttleMs?: number;
}

/** Options of {@link TaskRunner.post}. */
export interface PostOptions {
  /** Aborting it cancels the task, queued or running. */
  readonly signal?: AbortSignal;
  /** Wait this long before queueing the task, in milliseconds. */
  readonly delayMs?: number;
}

/** A posted task. */
export interface Task<T> {
  readonly state: Signal<TaskState>;
  /** Resolves with the work's result. Rejects with an `AbortError` if the task is cancelled. */
  readonly result: Promise<T>;
  /** Cancels the task: a queued task never runs; a running task's signal is aborted. */
  cancel(): void;
}

/** A task that runs the same work each time it is scheduled. */
export interface ScheduledTask {
  readonly state: Signal<TaskState | 'idle'>;
  /** Runs the work after `delayMs`. Scheduling again before then postpones it (debouncing). */
  schedule(delayMs?: number): void;
  /** Cancels the pending or running run. */
  cancel(): void;
}

/** Work that can be cancelled through its signal. */
export type TaskWork<T> = (signal: AbortSignal) => T | Promise<T>;

interface Entry {
  readonly controller: AbortController;
  readonly state: WritableSignal<TaskState>;
  start(): void;
  cancel(): void;
}

/** The error a cancelled task rejects with. */
export function abortError(): DOMException {
  return new DOMException('Cancelled', 'AbortError');
}

/** Whether `error` is a cancellation (an `AbortError`). */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * A queue that runs tasks with limited concurrency and an optional minimum interval between
 * starts: the `RequestProcessor` equivalent. Each task gets an `AbortSignal` for cancellation.
 *
 * @example
 * const runner = new TaskRunner({ concurrency: 2 });
 * const task = runner.post((signal) => fetch(url, { signal }).then((r) => r.json()));
 * task.cancel();
 */
export class TaskRunner {
  private readonly concurrency: number;
  private readonly throttleMs: number;
  private readonly queue: Entry[] = [];
  private readonly active = new Set<Entry>();
  private readonly queuedCount = signal(0);
  private readonly runningCount = signal(0);
  private lastStart = -Infinity;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Tasks waiting to run. */
  readonly pending: Signal<number> = this.queuedCount.asReadonly();
  /** Tasks running now. */
  readonly running: Signal<number> = this.runningCount.asReadonly();

  constructor(options: TaskRunnerOptions = {}) {
    this.concurrency = Math.max(1, options.concurrency ?? 1);
    this.throttleMs = Math.max(0, options.throttleMs ?? 0);
  }

  /** Queues `work`. */
  post<T>(work: TaskWork<T>, options: PostOptions = {}): Task<T> {
    const controller = new AbortController();
    const state = signal<TaskState>('queued');
    const settle: { resolve?: (value: T) => void; reject?: (error: unknown) => void } = {};
    const result = new Promise<T>((resolve, reject) => {
      settle.resolve = resolve;
      settle.reject = reject;
    });
    // A cancelled task's rejection is expected; avoid unhandled-rejection noise.
    result.catch(() => undefined);
    const entry: Entry = {
      controller,
      state,
      cancel: () => {
        cancel();
      },
      start: () => {
        state.set('running');
        Promise.resolve()
          .then(() => work(controller.signal))
          .then(
            (value) => {
              if (untracked(state) === 'running') state.set('done');
              settle.resolve?.(value);
            },
            (error: unknown) => {
              if (untracked(state) === 'running') state.set('failed');
              settle.reject?.(error);
            },
          )
          .finally(() => {
            this.active.delete(entry);
            this.counts();
            this.pump();
          });
      },
    };

    const cancel = () => {
      const current = untracked(state);
      if (current === 'done' || current === 'failed' || current === 'cancelled') return;
      state.set('cancelled');
      controller.abort(abortError());
      const index = this.queue.indexOf(entry);
      if (index >= 0) this.queue.splice(index, 1);
      this.counts();
      settle.reject?.(abortError());
    };
    if (options.signal?.aborted) cancel();
    options.signal?.addEventListener('abort', cancel, { once: true });

    const enqueue = () => {
      if (untracked(state) !== 'queued') return;
      this.queue.push(entry);
      this.counts();
      this.pump();
    };
    if (options.delayMs && options.delayMs > 0) setTimeout(enqueue, options.delayMs);
    else enqueue();
    return { state: state.asReadonly(), result, cancel };
  }

  /**
   * Creates a task for `work` that runs whenever it is scheduled. Scheduling again before it
   * starts postpones it, and a run that is still going is cancelled by the next schedule.
   */
  create(work: TaskWork<unknown>): ScheduledTask {
    const state = signal<TaskState | 'idle'>('idle');
    let current: Task<unknown> | null = null;
    let delay: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
      if (delay !== null) {
        clearTimeout(delay);
        delay = null;
        state.set('cancelled');
      }
      current?.cancel();
    };
    return {
      state: state.asReadonly(),
      cancel,
      schedule: (delayMs = 0) => {
        cancel();
        state.set('queued');
        delay = setTimeout(() => {
          delay = null;
          const task = this.post(work);
          current = task;
          state.set('running');
          const follow = () => {
            if (current === task) state.set(untracked(task.state));
          };
          task.result.then(follow, follow);
        }, delayMs);
      },
    };
  }

  /** Cancels every queued and running task. */
  cancelAll(): void {
    for (const entry of [...this.queue, ...this.active]) entry.cancel();
  }

  private pump(): void {
    if (this.timer !== null) return;
    while (this.active.size < this.concurrency && this.queue.length > 0) {
      const wait = this.lastStart + this.throttleMs - Date.now();
      if (wait > 0) {
        this.timer = setTimeout(() => {
          this.timer = null;
          this.pump();
        }, wait);
        return;
      }
      const entry = this.queue.shift();
      if (!entry) return;
      this.active.add(entry);
      this.lastStart = Date.now();
      this.counts();
      entry.start();
    }
  }

  private counts(): void {
    untracked(() => {
      this.queuedCount.set(this.queue.length);
      this.runningCount.set(this.active.size);
    });
  }
}
