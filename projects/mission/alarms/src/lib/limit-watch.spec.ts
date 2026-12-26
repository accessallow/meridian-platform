import { Condition } from '@mc/model';
import { LimitEvent, LimitWatch } from './limit-watch';

/** Feeds conditions, one a second, written as n, w and a. Returns the events. */
function watch(conditions: string): LimitEvent[] {
  const names: Record<string, Condition> = { n: 'nominal', w: 'warning', a: 'alarm' };
  const limits = new LimitWatch();
  return Array.from(conditions).flatMap(
    (c, i) => limits.next(names[c] ?? 'nominal', i, i * 10) ?? [],
  );
}

const calm = 'n'.repeat(10);

describe('LimitWatch', () => {
  it('raises after three samples in a row, at the time of the first', () => {
    expect(watch('nnwwnww')).toEqual([]);
    expect(watch('nnwww')).toEqual([{ kind: 'raised', severity: 'warning', at: 2, value: 40 }]);
  });

  it('gives the severity that all of them agree on, then raises it again when it gets worse', () => {
    expect(watch('awa').map((e) => e.kind === 'raised' && e.severity)).toEqual(['warning']);
    expect(watch('wwwaaa')).toEqual([
      { kind: 'raised', severity: 'warning', at: 0, value: 20 },
      { kind: 'raised', severity: 'alarm', at: 3, value: 50 },
    ]);
    expect(watch('aaawww' + 'a')).toHaveLength(1);
  });

  it('clears after ten good samples in a row, at the time of the first', () => {
    expect(watch('www' + 'nnnnnw' + calm)).toEqual([
      { kind: 'raised', severity: 'warning', at: 0, value: 20 },
      { kind: 'cleared', at: 9 },
    ]);
    expect(watch('www' + calm + 'www').map((e) => e.kind)).toEqual(['raised', 'cleared', 'raised']);
  });
});
