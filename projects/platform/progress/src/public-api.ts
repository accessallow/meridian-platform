/*
 * Public API surface of @meridian/progress.
 */

export { progressModule } from './lib/progress-module';
export {
  ProgressHandle,
  type ProgressHandleOptions,
  type ProgressState,
} from './lib/progress-handle';
export { ProgressService, type RunOptions } from './lib/progress-service';
export {
  abortError,
  isAbortError,
  TaskRunner,
  type PostOptions,
  type ScheduledTask,
  type Task,
  type TaskRunnerOptions,
  type TaskState,
  type TaskWork,
} from './lib/task-runner';
export { runInWorker, type WorkerOptions } from './lib/worker';
