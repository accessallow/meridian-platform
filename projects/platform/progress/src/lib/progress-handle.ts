import { computed, Signal, signal, untracked, WritableSignal } from '@angular/core';
import { MessageRef } from '@meridian/core';

/** Where a task is. */
export type ProgressState = 'pending' | 'running' | 'finished' | 'cancelled';

/** Options of `ProgressService.createHandle`. */
export interface ProgressHandleOptions {
  /** Whether the user may cancel the task. Cancelling aborts {@link ProgressHandle.signal}. */
  readonly cancellable?: boolean;
  /** Called when the user cancels. */
  readonly onCancel?: () => void;
}

let nextId = 0;

/**
 * One running task's progress: the `ProgressHandle` equivalent. Call {@link start}, report with
 * {@link progress}, and always {@link finish}. While it runs it shows in the status bar.
 *
 * A handle is indeterminate until it is given a number of work units, by `start(units)` or
 * `switchToDeterminate(units)`.
 */
export class ProgressHandle {
  readonly id = `mp-progress-${String(++nextId)}`;
  readonly displayName: WritableSignal<MessageRef>;
  /** The latest detail message. */
  readonly message = signal<MessageRef>('');
  /** The number of work units, or `null` while indeterminate. */
  readonly total = signal<number | null>(null);
  /** Work units done. */
  readonly done = signal(0);
  readonly state = signal<ProgressState>('pending');
  readonly cancellable: boolean;
  /** Aborted when the task is cancelled. Pass it to `fetch` and other cancellable work. */
  readonly signal: AbortSignal;
  /** When the task started, in milliseconds since the epoch. */
  startedAt = 0;

  /** Done as a fraction from 0 to 1, or `null` while indeterminate. */
  readonly fraction: Signal<number | null> = computed(() => {
    const total = this.total();
    if (total === null) return null;
    return total <= 0 ? 1 : Math.min(1, this.done() / total);
  });

  private readonly abort = new AbortController();

  constructor(
    displayName: MessageRef,
    private readonly options: ProgressHandleOptions,
    private readonly onStateChange: (handle: ProgressHandle) => void,
  ) {
    this.displayName = signal<MessageRef>(displayName);
    this.cancellable = options.cancellable ?? false;
    this.signal = this.abort.signal;
  }

  /** Starts the task, determinate with `units` work units if given. */
  start(units?: number): void {
    if (untracked(this.state) !== 'pending') return;
    if (units !== undefined) this.total.set(units);
    this.startedAt = Date.now();
    this.setState('running');
  }

  /**
   * Reports progress: `progress('Reading…')`, `progress(3)` (work units done) or
   * `progress('Reading…', 3)`.
   */
  progress(messageOrUnits: MessageRef | number, units?: number): void {
    if (typeof messageOrUnits === 'number') {
      this.done.set(messageOrUnits);
    } else {
      this.message.set(messageOrUnits);
      if (units !== undefined) this.done.set(units);
    }
  }

  /** Makes the progress indeterminate. */
  switchToIndeterminate(): void {
    this.total.set(null);
  }

  /** Makes the progress determinate with `units` work units, `done` of them done. */
  switchToDeterminate(units: number, done = 0): void {
    this.total.set(units);
    this.done.set(done);
  }

  /** Finishes the task, removing it from the status bar. */
  finish(): void {
    const state = untracked(this.state);
    if (state === 'finished' || state === 'cancelled') return;
    this.setState('finished');
  }

  /** Cancels a cancellable task. Returns whether it was cancelled. */
  cancel(): boolean {
    const state = untracked(this.state);
    if (!this.cancellable || state === 'finished' || state === 'cancelled') return false;
    this.setState('cancelled');
    this.abort.abort(new DOMException('Cancelled', 'AbortError'));
    this.options.onCancel?.();
    return true;
  }

  private setState(state: ProgressState): void {
    this.state.set(state);
    this.onStateChange(this);
  }
}
