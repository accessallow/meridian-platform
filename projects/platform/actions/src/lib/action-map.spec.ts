import { computed } from '@angular/core';
import { ActionMap } from './action-map';

describe('ActionMap', () => {
  it('sets, gets and removes handlers, live', () => {
    const map = new ActionMap();
    const has = computed(() => map.get('delete') !== null);
    const handler = { perform: () => undefined };

    expect(has()).toBe(false);
    const remove = map.set('delete', handler);
    expect(has()).toBe(true);
    expect(map.get('delete')).toBe(handler);
    expect(map.keys()).toEqual(['delete']);

    remove();
    expect(has()).toBe(false);
    map.remove('never-set');
    expect(map.keys()).toEqual([]);
  });

  it('does not remove a newer handler with an old remover', () => {
    const map = new ActionMap();
    const removeOld = map.set('copy', { perform: () => undefined });
    const newer = { perform: () => undefined };
    map.set('copy', newer);
    removeOld();
    expect(map.get('copy')).toBe(newer);
  });
});
