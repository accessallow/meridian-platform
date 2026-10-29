import { Injectable, Signal, signal, untracked } from '@angular/core';
import { MessageRef } from '@meridian/core';
import { ProgressHandle, ProgressHandleOptions } from './progress-handle';

/** Options of {@link ProgressService.run}. */
export interface RunOptions extends ProgressHandleOptions {
  /** Work units, for determinate progress. */
  readonly units?: number;
}

/**
 * Creates progress handles and tracks the running ones: the `ProgressHandleFactory` equivalent.
 * The status bar shows the latest running task and opens a list of all of them.
 *
 * @example
 * await progress.run('Exporting', async (handle) => {
 *   for (const [i, row] of rows.entries()) {
 *     handle.signal.throwIfAborted();
 *     handle.progress(`Row ${i + 1}`, i + 1);
 *     await write(row);
 *   }
 * }, { cancellable: true, units: rows.length });
 */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly running = signal<readonly ProgressHandle[]>([]);

  /** The running tasks, oldest first. */
  readonly tasks: Signal<readonly ProgressHandle[]> = this.running.asReadonly();

  /** Creates a handle. It appears in the status bar once started, until it finishes. */
  createHandle(displayName: MessageRef, options: ProgressHandleOptions = {}): ProgressHandle {
    return new ProgressHandle(displayName, options, (handle) => {
      this.update(handle);
    });
  }

  /**
   * Runs `work` with a started handle and finishes it afterwards, whether `work` succeeds or
   * fails.
   */
  async run<T>(
    displayName: MessageRef,
    work: (handle: ProgressHandle) => T | Promise<T>,
    options: RunOptions = {},
  ): Promise<T> {
    const handle = this.createHandle(displayName, options);
    handle.start(options.units);
    try {
      return await work(handle);
    } finally {
      handle.finish();
    }
  }

  private update(handle: ProgressHandle): void {
    const state = untracked(handle.state);
    untracked(() => {
      this.running.update((tasks) => {
        const others = tasks.filter((t) => t !== handle);
        return state === 'running' ? [...others, handle] : others;
      });
    });
  }
}
