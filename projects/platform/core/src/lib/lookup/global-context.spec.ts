import { computed } from '@angular/core';
import { createTestPlatform } from '@meridian/testing';
import { AbstractLookup, InstanceContent } from './instance-content';

class Customer {
  constructor(readonly name: string) {}
}

function view(...customers: Customer[]) {
  const content = new InstanceContent();
  content.set(customers);
  return { content, lookup: new AbstractLookup(content) };
}

describe('GlobalContext', () => {
  it('follows the active view and its selection, like actionsGlobalContext()', async () => {
    const { globalContext } = await createTestPlatform();
    const selected = computed(() => globalContext.lookup.lookupAll(Customer).map((c) => c.name));
    const explorer = view(new Customer('Acme'));
    const editor = view(new Customer('Globex'));

    expect(selected()).toEqual([]);
    globalContext.setActiveLookup(explorer.lookup);
    expect(selected()).toEqual(['Acme']);
    expect(globalContext.activeLookup()).toBe(explorer.lookup);

    explorer.content.set([new Customer('Initech'), new Customer('Umbrella')]);
    expect(selected()).toEqual(['Initech', 'Umbrella']);

    globalContext.setActiveLookup(editor.lookup);
    expect(selected()).toEqual(['Globex']);

    globalContext.setActiveLookup(null);
    expect(selected()).toEqual([]);
    expect(globalContext.activeLookup()).toBeNull();
  });
});
