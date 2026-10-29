import { abortError } from './task-runner';

/** Options of {@link runInWorker}. */
export interface WorkerOptions {
  /** Aborting it terminates the worker and rejects with an `AbortError`. */
  readonly signal?: AbortSignal;
}

interface WorkerReply {
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: string;
}

/**
 * Runs `fn(...args)` in a new Web Worker and resolves with its result. The worker is
 * terminated when the function settles or the signal aborts.
 *
 * `fn` is sent as source text, so it must be self-contained: it may not use variables, imports
 * or `this` from outside, and its arguments and result must be structured-cloneable. The
 * worker is created from a `blob:` URL; a Content Security Policy must allow `worker-src blob:`.
 *
 * @example
 * const primes = await runInWorker((limit: number) => {
 *   let count = 0;
 *   for (let n = 2; n < limit; n++) { … }
 *   return count;
 * }, [5_000_000], { signal });
 */
export function runInWorker<A extends readonly unknown[], R>(
  fn: (...args: A) => R | Promise<R>,
  args: A,
  options: WorkerOptions = {},
): Promise<R> {
  const { signal } = options;
  if (signal?.aborted) return Promise.reject(abortError());
  const source = [
    'self.onmessage = async (event) => {',
    '  try {',
    `    const value = await (${fn.toString()})(...event.data);`,
    '    self.postMessage({ ok: true, value });',
    '  } catch (error) {',
    '    self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });',
    '  }',
    '};',
  ].join('\n');
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  return new Promise<R>((resolve, reject) => {
    const done = () => {
      worker.terminate();
      URL.revokeObjectURL(url);
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      done();
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      done();
      if (event.data.ok) resolve(event.data.value as R);
      else reject(new Error(event.data.error ?? 'The worker failed.'));
    };
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      done();
      reject(new Error(event.message || 'The worker failed.'));
    };
    worker.postMessage(args);
  });
}
