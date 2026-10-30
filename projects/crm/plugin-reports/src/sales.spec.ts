import { Customer, Order } from '@crm/model';
import {
  axisTicks,
  change,
  compact,
  inPeriod,
  monthName,
  ordersByStatus,
  period,
  revenueByCountry,
  revenueByMonth,
  salesFigures,
  topCustomers,
} from './sales';

function order(
  id: string,
  customerId: string,
  date: string,
  total: number,
  status: Order['status'] = 'paid',
): Order {
  return {
    id,
    customerId,
    date,
    status,
    lines: [{ productId: 'P-1', quantity: 1, unitPrice: total }],
  };
}

function customer(id: string, name: string, country: string): Customer {
  return {
    id,
    kind: 'business',
    name,
    email: 'a@example.com',
    phone: '',
    city: '',
    country,
    segment: 'smb',
    creditLimit: 0,
    active: true,
    since: '2020-01-01',
    notes: '',
  };
}

const today = new Date(2026, 9, 30);

describe('sales figures', () => {
  it('takes whole months up to today, and the same length just before', () => {
    expect(period(3, today)).toEqual({
      months: ['2026-08', '2026-09', '2026-10'],
      until: '2026-10-30',
    });
    expect(period(3, today, 1).months).toEqual(['2026-05', '2026-06', '2026-07']);
    expect(period(12, today).months[0]).toBe('2025-11');
    const p = period(3, today);
    expect(inPeriod(order('1', 'C', '2026-08-01', 1), p)).toBe(true);
    expect(inPeriod(order('2', 'C', '2026-10-30', 1), p)).toBe(true);
    expect(inPeriod(order('3', 'C', '2026-10-31', 1), p)).toBe(false);
    expect(inPeriod(order('4', 'C', '2026-07-31', 1), p)).toBe(false);
  });

  it('sums revenue per month, with the year on January and the first month', () => {
    const bars = revenueByMonth(
      [
        order('1', 'C', '2025-12-05', 10),
        order('2', 'C', '2025-12-20', 5),
        order('3', 'C', '2026-01-02', 7),
      ],
      period(3, new Date(2026, 1, 10)),
    );
    expect(bars.map((b) => [b.tick, b.label, b.value, b.key])).toEqual([
      ['Dec ’25', 'Dec 2025', 15, '2025-12'],
      ['Jan ’26', 'Jan 2026', 7, '2026-01'],
      ['Feb', 'Feb 2026', 0, '2026-02'],
    ]);
    expect(monthName('2026-11')).toBe('Nov 2026');
  });

  it('totals tiles and compares periods', () => {
    expect(salesFigures([order('1', 'C', 'x', 100, 'open'), order('2', 'C', 'x', 300)])).toEqual({
      revenue: 400,
      orders: 2,
      average: 200,
      open: 1,
    });
    expect(salesFigures([])).toEqual({ revenue: 0, orders: 0, average: 0, open: 0 });
    expect(change(150, 100)).toBe(0.5);
    expect(change(50, 100)).toBe(-0.5);
    expect(change(5, 0)).toBeNull();
  });

  it('counts statuses and ranks customers and countries', () => {
    const customers = [
      customer('A', 'Acme', 'Germany'),
      customer('B', 'Bolt', 'France'),
      customer('C', 'Core', 'Germany'),
    ];
    const orders = [
      order('1', 'A', 'x', 100, 'open'),
      order('2', 'B', 'x', 300),
      order('3', 'C', 'x', 250, 'cancelled'),
      order('4', 'Z', 'x', 1),
    ];
    expect(ordersByStatus(orders).map((b) => [b.label, b.value, b.key])).toEqual([
      ['Open', 1, 'open'],
      ['Shipped', 0, 'shipped'],
      ['Paid', 2, 'paid'],
      ['Cancelled', 1, 'cancelled'],
    ]);
    expect(topCustomers(orders, customers, 2).map((b) => [b.label, b.value, b.key])).toEqual([
      ['Bolt', 300, 'B'],
      ['Core', 250, 'C'],
    ]);
    expect(revenueByCountry(orders, customers).map((b) => [b.label, b.value])).toEqual([
      ['Germany', 350],
      ['France', 300],
      ['Unknown', 1],
    ]);
  });

  it('picks round axis steps and short labels', () => {
    expect(axisTicks(0)).toEqual([0]);
    expect(axisTicks(100)).toEqual([0, 25, 50, 75, 100]);
    expect(axisTicks(130_000)).toEqual([0, 50_000, 100_000, 150_000]);
    expect(axisTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(compact(150_000, true)).toBe('€150K');
    expect(compact(1_200_000, false)).toBe('1.2M');
  });
});
