import { inject, Injectable, InjectionToken, Signal, signal, untracked } from '@angular/core';

/** Log severities, from least to most severe. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const SEVERITY: Readonly<Record<LogLevel, number>> = { debug: 0, info: 1, warn: 2, error: 3 };

/** One log entry. */
export interface LogRecord {
  readonly time: number;
  readonly level: LogLevel;
  /** Who logged it: a module id or a platform subsystem, e.g. `'meridian.i18n'`. */
  readonly source: string;
  readonly message: string;
  readonly data: readonly unknown[];
}

/** A logger bound to one source. */
export interface Logger {
  readonly source: string;
  debug(message: string, ...data: unknown[]): void;
  info(message: string, ...data: unknown[]): void;
  warn(message: string, ...data: unknown[]): void;
  error(message: string, ...data: unknown[]): void;
}

/** Receives every record at or above the service's level. */
export type LogSink = (record: LogRecord) => void;

/** Writes records to the browser console. */
export const consoleLogSink: LogSink = ({ level, source, message, data }) => {
  console[level](`[${source}] ${message}`, ...data);
};

/** Settings for the {@link LogService}. */
export interface LogOptions {
  /** Minimum level that is recorded. Default `'info'`. */
  readonly level?: LogLevel;
  /** Sinks installed at startup. Default: the console. */
  readonly sinks?: readonly LogSink[];
  /** How many recent records {@link LogService.records} keeps. Default 500. */
  readonly capacity?: number;
}

/** Configures the {@link LogService}. Provided by `provideMeridianPlatform`. */
export const LOG_OPTIONS = new InjectionToken<LogOptions>('LOG_OPTIONS', { factory: () => ({}) });

/**
 * Platform logging. Every module gets a {@link Logger} for its own id through `ModuleContext`.
 * Recent records are kept in {@link LogService.records} for the output window and exception
 * reporter.
 */
@Injectable()
export class LogService {
  private readonly options = inject(LOG_OPTIONS);
  private readonly sinks = new Set<LogSink>(this.options.sinks ?? [consoleLogSink]);
  private readonly recent = signal<readonly LogRecord[]>([]);
  private readonly capacity = this.options.capacity ?? 500;

  /** Minimum level that is recorded. */
  readonly level = signal<LogLevel>(this.options.level ?? 'info');

  /** The most recent records, oldest first. */
  readonly records: Signal<readonly LogRecord[]> = this.recent.asReadonly();

  /** Returns a logger for `source`. */
  forSource(source: string): Logger {
    const log =
      (level: LogLevel) =>
      (message: string, ...data: unknown[]) => {
        this.log(level, source, message, data);
      };
    return {
      source,
      debug: log('debug'),
      info: log('info'),
      warn: log('warn'),
      error: log('error'),
    };
  }

  /** Records a message. Safe to call from inside a `computed`. */
  log(level: LogLevel, source: string, message: string, data: readonly unknown[] = []): void {
    if (SEVERITY[level] < SEVERITY[untracked(this.level)]) return;
    const record: LogRecord = { time: Date.now(), level, source, message, data };
    untracked(() => {
      this.recent.update((records) => [...records, record].slice(-this.capacity));
    });
    for (const sink of this.sinks) {
      try {
        sink(record);
      } catch {
        // A failing sink must never break the code that logged.
      }
    }
  }

  /** Adds a sink and returns a function that removes it. */
  addSink(sink: LogSink): () => void {
    this.sinks.add(sink);
    return () => this.sinks.delete(sink);
  }
}
