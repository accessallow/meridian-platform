import { Injector } from '@angular/core';
import { NotificationService } from '@meridian/notifications';
import { IOProvider } from '@meridian/output';
import { isAbortError, ProgressService, runInWorker } from '@meridian/progress';
import { WindowManager } from '@meridian/windows';

const ESC = '\u001b';
const STEPS = 20;

/** Waits `ms`, rejecting with the signal's reason if it aborts first. */
function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    });
  });
}

/**
 * Tools › Samples › Run Sample Task: 20 cancellable steps with determinate progress, logged in
 * colour to the Output tab "Sample Task" with a hyperlink, and a notification at the end.
 */
export async function runSampleTask(injector: Injector, stepMs = 100): Promise<void> {
  const progress = injector.get(ProgressService);
  const notifications = injector.get(NotificationService);
  const windows = injector.get(WindowManager);
  const io = injector.get(IOProvider).getIO('Sample Task');
  io.select();
  io.out.println(`${ESC}[1;36mSample task${ESC}[0m started at ${new Date().toLocaleTimeString()}`);
  try {
    await progress.run(
      'Sample task',
      async (handle) => {
        for (let step = 1; step <= STEPS; step++) {
          handle.progress(`Step ${String(step)} of ${String(STEPS)}`, step - 1);
          await delay(stepMs, handle.signal);
          if (step === 13) {
            io.err.println(`${ESC}[33mStep 13: unlucky, but carrying on${ESC}[0m`);
          } else {
            io.out.println(`Step ${String(step)} ${ESC}[32mok${ESC}[0m`);
          }
          handle.progress(step);
        }
      },
      { cancellable: true, units: STEPS },
    );
    io.out.print('Done. ');
    io.out.println('Show the Sample Explorer', () => {
      void windows.open('crm.sampleExplorer');
    });
    notifications.notify({
      title: 'Sample task finished',
      detail: `${String(STEPS)} steps completed.`,
      category: 'success',
      actions: [
        {
          label: 'Show Output',
          perform: () => {
            io.select();
          },
        },
      ],
    });
  } catch (error) {
    if (!isAbortError(error)) throw error;
    io.err.println('Cancelled.');
    notifications.notify({ title: 'Sample task cancelled', category: 'warning' });
  }
}

/** Counts the primes below `limit`. Runs in a worker, so it must be self-contained. */
export function countPrimes(limit: number): number {
  const composite = new Uint8Array(limit);
  let count = 0;
  for (let n = 2; n < limit; n++) {
    if (composite[n]) continue;
    count++;
    for (let m = n * n; m < limit; m += n) composite[m] = 1;
  }
  return count;
}

/** Tools › Samples › Count Primes in a Worker: a cancellable Web Worker computation. */
export async function countPrimesInWorker(injector: Injector, limit = 5_000_000): Promise<void> {
  const notifications = injector.get(NotificationService);
  try {
    const count = await injector
      .get(ProgressService)
      .run(
        `Counting primes below ${limit.toLocaleString('en')}`,
        (handle) => runInWorker(countPrimes, [limit], { signal: handle.signal }),
        { cancellable: true },
      );
    notifications.notify({
      title: 'Primes counted',
      detail: `There are ${count.toLocaleString('en')} primes below ${limit.toLocaleString('en')}.`,
      category: 'success',
    });
  } catch (error) {
    if (!isAbortError(error)) throw error;
    notifications.notify({ title: 'Counting cancelled', category: 'warning', priority: 'low' });
  }
}

/** Tools › Samples › Throw an Error: an uncaught error, reported as a notification. */
export function throwSampleError(): void {
  setTimeout(() => {
    throw new Error('This is a sample error, thrown on purpose.');
  });
}
