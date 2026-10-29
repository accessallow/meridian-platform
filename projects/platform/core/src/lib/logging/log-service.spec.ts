import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { consoleLogSink, LOG_OPTIONS, LogRecord, LogService } from './log-service';

function service(options: { level?: 'debug' | 'info' | 'warn' | 'error'; capacity?: number } = {}) {
  const records: LogRecord[] = [];
  TestBed.configureTestingModule({
    providers: [
      LogService,
      {
        provide: LOG_OPTIONS,
        useValue: { ...options, sinks: [(r: LogRecord) => records.push(r)] },
      },
    ],
  });
  return { log: TestBed.inject(LogService), sunk: records };
}

describe('LogService', () => {
  it('records messages per source at or above the level', () => {
    const { log, sunk } = service({ level: 'info' });
    const logger = log.forSource('crm.explorer');
    logger.debug('hidden');
    logger.info('shown', { id: 1 });
    logger.warn('careful');
    logger.error('broken');

    expect(log.records().map((r) => [r.level, r.source, r.message])).toEqual([
      ['info', 'crm.explorer', 'shown'],
      ['warn', 'crm.explorer', 'careful'],
      ['error', 'crm.explorer', 'broken'],
    ]);
    expect(log.records()[0]?.data).toEqual([{ id: 1 }]);
    expect(sunk).toHaveLength(3);
    expect(logger.source).toBe('crm.explorer');
  });

  it('changes level at runtime', () => {
    const { log } = service({ level: 'error' });
    log.forSource('x').warn('dropped');
    log.level.set('debug');
    log.forSource('x').debug('kept');
    expect(log.records().map((r) => r.message)).toEqual(['kept']);
  });

  it('keeps only the most recent records', () => {
    const { log } = service({ capacity: 2 });
    for (const n of [1, 2, 3]) log.log('info', 'x', `m${String(n)}`);
    expect(log.records().map((r) => r.message)).toEqual(['m2', 'm3']);
  });

  it('can log from inside a computed', () => {
    const { log } = service();
    const value = computed(() => {
      log.forSource('x').warn('from computed');
      return 1;
    });
    expect(value()).toBe(1);
    expect(log.records()).toHaveLength(1);
  });

  it('adds and removes sinks, and survives failing sinks', () => {
    const { log } = service();
    const extra: string[] = [];
    const remove = log.addSink((r) => extra.push(r.message));
    log.addSink(() => {
      throw new Error('sink failed');
    });
    log.log('info', 'x', 'one');
    remove();
    log.log('info', 'x', 'two');
    expect(extra).toEqual(['one']);
  });

  it('defaults to info level, the console sink and default options', () => {
    TestBed.configureTestingModule({ providers: [LogService] });
    const log = TestBed.inject(LogService);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    log.forSource('x').debug('not recorded');
    log.forSource('x').info('hello', 42);
    expect(info).toHaveBeenCalledWith('[x] hello', 42);
    expect(log.records()).toHaveLength(1);
    info.mockRestore();
  });

  it('writes to the matching console method', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    consoleLogSink({ time: 0, level: 'error', source: 's', message: 'm', data: [] });
    expect(error).toHaveBeenCalledWith('[s] m');
    error.mockRestore();
  });
});
