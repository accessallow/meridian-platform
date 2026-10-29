import { signal } from '@angular/core';
import { capability, msg } from '@meridian/core';
import { BeanNode } from './bean-node';
import { findProperty, formatValue, isoDate, property, propertySet } from './property';

interface Customer {
  readonly name: string;
  readonly revenue: number;
  readonly active: boolean;
  readonly tier: 'gold' | 'silver';
  readonly since: Date;
  readonly id: string;
}

const Customer = capability<Customer>('test.Customer');

const acme: Customer = {
  name: 'Acme',
  revenue: 1200,
  active: true,
  tier: 'gold',
  since: new Date(2020, 0, 15),
  id: 'c1',
};

describe('BeanNode', () => {
  function setup(onChange?: (bean: unknown) => void) {
    const node = new BeanNode<Customer>(
      acme,
      {
        nameKey: 'name',
        icon: (c) => (c.active ? 'users' : null),
        shortDescription: (c) => `Customer since ${isoDate(c.since)}`,
        token: Customer,
        categories: [{ id: 'sales', displayName: 'Sales' }],
        properties: [
          {
            key: 'name',
            displayName: 'Name',
            validate: (v) => {
              if (!v) throw new Error('A name is required.');
            },
          },
          { key: 'revenue', displayName: 'Revenue', category: 'sales', attrs: { min: 0 } },
          { key: 'active', description: 'Still buying' },
          {
            key: 'tier',
            category: 'sales',
            options: [
              { value: 'gold', label: 'Gold' },
              { value: 'silver', label: 'Silver' },
            ],
          },
          { key: 'since', format: (d) => d.getFullYear().toString() },
          { key: 'id', readOnly: true, hidden: true, type: 'string' },
        ],
      },
      onChange ? { onChange } : {},
    );
    return { node };
  }

  it('derives its presentation from the bean', () => {
    const { node } = setup();
    expect(node.displayName()).toBe('Acme');
    expect(node.name()).toBe('Acme');
    expect(node.icon()).toBe('users');
    expect(node.shortDescription()).toBe('Customer since 2020-01-15');
    expect(node.lookup.lookup(Customer)).toBe(acme);
    expect(node.lookup.lookup(Date)).toBeNull();
  });

  it('builds categorised properties with inferred types', () => {
    const { node } = setup();
    const sets = node.propertySets();
    expect(sets.map((s) => s.id)).toEqual(['properties', 'sales']);
    expect(sets[1]?.properties.map((p) => p.id)).toEqual(['revenue', 'tier']);
    const types = Object.fromEntries(
      sets.flatMap((s) => s.properties).map((p) => [p.id, p.type] as const),
    );
    expect(types).toEqual({
      name: 'string',
      revenue: 'number',
      active: 'boolean',
      tier: 'enum',
      since: 'date',
      id: 'string',
    });
    const id = findProperty(sets, 'id');
    expect(id?.readOnly()).toBe(true);
    expect(id?.hidden).toBe(true);
    expect(findProperty(sets, 'active')?.displayName).toBe('active');
    expect(findProperty(sets, 'active')?.description).toBe('Still buying');
    expect(findProperty(sets, 'since')?.format(acme.since)).toBe('2020');
    expect(findProperty(sets, 'tier')?.format('silver')).toBe('Silver');
    expect(findProperty(sets, 'nothing')).toBeNull();
  });

  it('edits by replacing the bean, validating first and reporting the change', async () => {
    const changes: unknown[] = [];
    const { node } = setup((bean) => changes.push(bean));
    const revenue = findProperty(node.propertySets(), 'revenue');
    await revenue?.setValue(1500);
    expect(node.bean().revenue).toBe(1500);
    expect(revenue?.value()).toBe(1500);
    expect(changes).toHaveLength(1);
    expect(node.lookup.lookup(Customer)?.revenue).toBe(1500);

    expect(node.canRename()).toBe(true);
    await node.setName('Acme Ltd');
    expect(node.displayName()).toBe('Acme Ltd');
    await expect(node.setName('')).rejects.toThrow('A name is required.');
    expect(() => findProperty(node.propertySets(), 'id')?.setValue('x')).toThrow(/read-only/);
  });

  it('follows a bean signal, and cannot be renamed without a name key', async () => {
    const bean = signal({ title: 'Report', pages: 3 });
    const node = new BeanNode(bean, {
      displayName: (b) => `${b.title} (${String(b.pages)})`,
      icon: 'file',
      properties: [{ key: 'pages' }],
    });
    expect(node.displayName()).toBe('Report (3)');
    expect(node.name()).toBe('Report (3)');
    bean.set({ title: 'Memo', pages: 1 });
    expect(node.displayName()).toBe('Memo (1)');
    expect(node.icon()).toBe('file');
    expect(node.shortDescription()).toBe('');
    expect(node.canRename()).toBe(false);
    await expect(node.setName('x')).rejects.toThrow(/cannot be renamed/);
    expect(node.lookup.lookup(Customer)).toBeNull();
    const readOnlyName = new BeanNode(
      { name: 'x' },
      { nameKey: 'name', properties: [{ key: 'name', readOnly: true }] },
    );
    expect(readOnlyName.canRename()).toBe(false);
    expect(new BeanNode({ a: 1 }, { properties: [] }).displayName()).toBe('');
  });
});

describe('property', () => {
  it('infers the type and is read-only without a setter', () => {
    const p = property({ id: 'x', value: () => 'text' });
    expect(p.type).toBe('string');
    expect(p.displayName).toBe('x');
    expect(p.readOnly()).toBe(true);
    expect(p.options).toEqual([]);
    expect(p.attrs).toEqual({});
    expect(p.customEditor).toBeNull();
    expect(p.format('text')).toBe('text');
  });

  it('can be made read-only dynamically', () => {
    const locked = signal(false);
    const value = signal(1);
    const p = property({
      id: 'n',
      value,
      set: (v) => {
        value.set(v);
      },
      readOnly: () => locked(),
    });
    expect(p.readOnly()).toBe(false);
    void p.setValue(2);
    expect(value()).toBe(2);
    locked.set(true);
    expect(p.readOnly()).toBe(true);
  });

  it('builds property sets', () => {
    const p = property({ id: 'a', value: () => 1 });
    expect(propertySet('s', 'Set', [p])).toEqual({ id: 's', displayName: 'Set', properties: [p] });
    expect(propertySet('s', 'Set', [], 'More')).toHaveProperty('description', 'More');
  });
});

describe('formatValue', () => {
  it('formats common values', () => {
    expect(formatValue(null)).toBe('');
    expect(formatValue(undefined)).toBe('');
    expect(formatValue(3)).toBe('3');
    expect(formatValue(true)).toBe('true');
    expect(formatValue(new Date(2024, 1, 3))).toBe('2024-02-03');
    expect(formatValue(new Date(Number.NaN))).toBe('');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
    expect(formatValue('b', [{ value: 'b', label: msg('k') }])).toBe('b');
  });
});
