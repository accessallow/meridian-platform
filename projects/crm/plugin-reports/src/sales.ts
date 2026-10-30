import { Customer, Order, orderTotal } from '@crm/model';

/** One bar of a chart. */
export interface Bar {
  /** The full label: tooltips, the data table and accessible names use it. */
  readonly label: string;
  readonly value: number;
  /** A short axis label; defaults to `label`. */
  readonly tick?: string;
  /** What the bar stands for, for example a customer id or an order status. */
  readonly key?: string;
}

/** A run of whole months ending with the current one, cut off at today. */
export interface Period {
  /** The months, oldest first, as `YYYY-MM`. */
  readonly months: readonly string[];
  /** Today, as `YYYY-MM-DD`: later orders are not in the period. */
  readonly until: string;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * The last `months` months up to `today`. With `back = 1` it is the period of the same length
 * just before, which the dashboard compares with.
 */
export function period(months: number, today = new Date(), back = 0): Period {
  const first = today.getMonth() - months * (back + 1) + 1;
  return {
    months: Array.from({ length: months }, (_, i) => {
      const d = new Date(today.getFullYear(), first + i, 1);
      return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}`;
    }),
    until: `${String(today.getFullYear())}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
  };
}

/** Whether the order is in the period. */
export function inPeriod(order: Order, p: Period): boolean {
  const month = order.date.slice(0, 7);
  const from = p.months[0] ?? '';
  const to = p.months[p.months.length - 1] ?? '';
  return order.date <= p.until && month >= from && month <= to;
}

/** `Nov 2026` for `2026-11`. */
export function monthName(month: string): string {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month} ${month.slice(0, 4)}`;
}

/** Revenue per month of the period, oldest first. Axis labels carry the year on January and the first month. */
export function revenueByMonth(orders: readonly Order[], p: Period): Bar[] {
  const totals = new Map<string, number>();
  for (const order of orders) {
    const month = order.date.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + orderTotal(order));
  }
  return p.months.map((month, i) => {
    const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month;
    return {
      label: monthName(month),
      tick: i === 0 || month.endsWith('-01') ? `${name} ’${month.slice(2, 4)}` : name,
      value: totals.get(month) ?? 0,
      key: month,
    };
  });
}

/** The figures of the dashboard's tiles. */
export interface SalesFigures {
  readonly revenue: number;
  readonly orders: number;
  readonly average: number;
  /** Orders not yet shipped. */
  readonly open: number;
}

/** Totals of a set of orders. */
export function salesFigures(orders: readonly Order[]): SalesFigures {
  const revenue = orders.reduce((sum, o) => sum + orderTotal(o), 0);
  return {
    revenue,
    orders: orders.length,
    average: orders.length ? revenue / orders.length : 0,
    open: orders.filter((o) => o.status === 'open').length,
  };
}

/** The relative change from `previous` to `current`, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  return previous === 0 ? null : (current - previous) / previous;
}

/** The order statuses, in the order the dashboard shows them. */
export const STATUSES: readonly Order['status'][] = ['open', 'shipped', 'paid', 'cancelled'];

/** `Shipped` for `shipped`. */
export function statusName(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** The number of orders per status. */
export function ordersByStatus(orders: readonly Order[]): Bar[] {
  return STATUSES.map((status) => ({
    label: statusName(status),
    value: orders.filter((o) => o.status === status).length,
    key: status,
  }));
}

function largest(totals: Map<string, number>, count: number): [string, number][] {
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, count);
}

/** The customers with the most revenue, largest first. */
export function topCustomers(
  orders: readonly Order[],
  customers: readonly Customer[],
  count = 5,
): Bar[] {
  const totals = new Map<string, number>();
  for (const order of orders) {
    totals.set(order.customerId, (totals.get(order.customerId) ?? 0) + orderTotal(order));
  }
  const byId = new Map(customers.map((c) => [c.id, c]));
  return largest(totals, count).map(([id, value]) => ({
    label: byId.get(id)?.name ?? id,
    value,
    key: id,
  }));
}

/** Revenue per country of the customers, largest first. */
export function revenueByCountry(
  orders: readonly Order[],
  customers: readonly Customer[],
  count = 6,
): Bar[] {
  const countries = new Map(customers.map((c) => [c.id, c.country]));
  const totals = new Map<string, number>();
  for (const order of orders) {
    const country = countries.get(order.customerId) ?? 'Unknown';
    totals.set(country, (totals.get(country) ?? 0) + orderTotal(order));
  }
  return largest(totals, count).map(([country, value]) => ({
    label: country,
    value,
    key: country,
  }));
}

/** About four round steps from 0 to at least `max`, for an axis. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0];
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * magnitude >= rough) ?? 10) * magnitude;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** `€1.2M` or `1.2K`: short numbers for axes. */
export function compact(value: number, currency: boolean): string {
  return value.toLocaleString('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
    ...(currency ? { style: 'currency', currency: 'EUR' } : {}),
  });
}
