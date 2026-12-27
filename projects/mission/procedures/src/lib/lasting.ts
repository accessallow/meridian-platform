import { ProcedureRun } from './procedure-runner';

/** A period as `04:05`, or `1:04:05` from an hour on. */
export function lasting(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${String(h)}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** What a run is waiting for at `time`, and how long still. Reactive. */
export function waitingFor(run: ProcedureRun, time: number): string | null {
  const text = run.waiting();
  const period = run.period();
  if (text === null || !period || period.until <= time) return text;
  return `${text}, ${lasting(period.until - time)} left`;
}
