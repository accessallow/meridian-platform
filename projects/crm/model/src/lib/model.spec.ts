import { isCustomer, money, orderTotal, validateCustomer } from './model';
import { random, seedData } from './seed';

describe('seed data', () => {
  it('is deterministic with 200 customers, 1,500 orders and 60 products', () => {
    const a = seedData();
    const b = seedData();
    expect(a).toEqual(b);
    expect([a.customers.length, a.orders.length, a.products.length]).toEqual([200, 1500, 60]);
    expect(new Set(a.customers.map((c) => c.id)).size).toBe(200);
    expect(a.customers.every(isCustomer)).toBe(true);
    expect(a.customers.every((c) => Object.keys(validateCustomer(c)).length === 0)).toBe(true);
    const ids = new Set(a.customers.map((c) => c.id));
    expect(a.orders.every((o) => ids.has(o.customerId) && o.lines.length > 0)).toBe(true);
    expect(seedData(7).customers[0]).not.toEqual(a.customers[0]);
    const next = random(1);
    expect(next()).toBeGreaterThanOrEqual(0);
  });

  it('dates orders in the three years up to the given day, never later', () => {
    const { orders } = seedData(2026, undefined, new Date(2026, 9, 30));
    const dates = orders.map((o) => o.date);
    expect(dates.every((d) => d >= '2023-10-31' && d <= '2026-10-30')).toBe(true);
    expect(dates.some((d) => d >= '2026-10-01')).toBe(true);
    expect(dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true);
    expect(seedData(2026, undefined, new Date(2026, 9, 30))).toEqual(
      seedData(2026, undefined, new Date(2026, 9, 30)),
    );
  });
});

describe('model helpers', () => {
  it('totals orders, formats money and validates customers', () => {
    expect(
      orderTotal({
        id: 'O-1',
        customerId: 'C-1',
        date: '2026-01-01',
        status: 'open',
        lines: [
          { productId: 'P-1', quantity: 2, unitPrice: 10 },
          { productId: 'P-2', quantity: 1, unitPrice: 5 },
        ],
      }),
    ).toBe(25);
    expect(money(1234)).toContain('1,234');
    expect(validateCustomer({ name: ' ', email: 'x', creditLimit: -1, since: '2026/1/1' })).toEqual(
      {
        name: 'Enter a name.',
        email: 'Enter a valid e-mail address.',
        creditLimit: 'The credit limit cannot be negative.',
        since: 'Use the format YYYY-MM-DD.',
      },
    );
    expect(validateCustomer({ name: 'Acme', email: 'a@b.co', creditLimit: 0 })).toEqual({});
    expect(isCustomer(null)).toBe(false);
    expect(isCustomer({ id: 'C-1' })).toBe(false);
  });
});
