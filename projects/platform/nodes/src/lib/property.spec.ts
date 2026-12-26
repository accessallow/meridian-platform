import { computed, signal } from '@angular/core';
import { property } from './property';

describe('property', () => {
  it('finds its type from the value, unless it is given', () => {
    const types = [1, true, new Date(0), 'text', null].map(
      (value) => property<unknown>({ id: 'p', value: () => value }).type,
    );
    expect(types).toEqual(['number', 'boolean', 'date', 'string', 'string']);
    expect(property({ id: 'p', type: 'color', value: () => '#fff' }).type).toBe('color');
  });

  it('does not make the code that builds it depend on its value', () => {
    const live = signal(1);
    let built = 0;
    const node = computed(() => {
      built++;
      return property({ id: 'p', value: () => live() });
    });
    const first = node();
    live.set(2);
    expect(node()).toBe(first);
    expect(built).toBe(1);
    expect(first.value()).toBe(2);
  });
});
