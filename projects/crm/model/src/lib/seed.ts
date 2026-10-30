import { Customer, Order, OrderLine, Product } from './model';

/** The deterministic sample data. */
export interface SeedData {
  readonly customers: readonly Customer[];
  readonly orders: readonly Order[];
  readonly products: readonly Product[];
}

/** A small, fast, seeded pseudo-random generator (mulberry32). */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COMPANIES = [
  'Acme',
  'Globex',
  'Initech',
  'Umbrella',
  'Hooli',
  'Vandelay',
  'Stark',
  'Wayne',
  'Wonka',
  'Tyrell',
  'Cyberdyne',
  'Soylent',
  'Oscorp',
  'Gringotts',
  'Monarch',
  'Aperture',
  'Massive',
  'Pied Piper',
  'Bluth',
  'Dunder',
];
const SUFFIXES = [
  'Industries',
  'Corporation',
  'Systems',
  'Logistics',
  'Foods',
  'Labs',
  'Retail',
  'Energy',
  'Media',
  'Partners',
];
const FIRST = [
  'Ada',
  'Alan',
  'Grace',
  'Linus',
  'Margaret',
  'Dennis',
  'Barbara',
  'Ken',
  'Frances',
  'Edsger',
  'Radia',
  'Tim',
  'Hedy',
  'John',
  'Katherine',
  'Donald',
];
const LAST = [
  'Lovelace',
  'Turing',
  'Hopper',
  'Torvalds',
  'Hamilton',
  'Ritchie',
  'Liskov',
  'Thompson',
  'Allen',
  'Dijkstra',
  'Perlman',
  'Berners-Lee',
  'Lamarr',
  'Backus',
  'Johnson',
  'Knuth',
];
const CITIES: readonly (readonly [string, string])[] = [
  ['Berlin', 'Germany'],
  ['Paris', 'France'],
  ['Madrid', 'Spain'],
  ['Milan', 'Italy'],
  ['Vienna', 'Austria'],
  ['Amsterdam', 'Netherlands'],
  ['Dublin', 'Ireland'],
  ['Lisbon', 'Portugal'],
  ['Prague', 'Czechia'],
  ['Oslo', 'Norway'],
  ['Bengaluru', 'India'],
  ['Pune', 'India'],
  ['Toronto', 'Canada'],
  ['Austin', 'USA'],
  ['Melbourne', 'Australia'],
];
const CATEGORIES = ['Hardware', 'Software', 'Services', 'Training', 'Support', 'Accessories'];
const PRODUCT_WORDS = [
  'Pro',
  'Lite',
  'Max',
  'Studio',
  'Cloud',
  'Edge',
  'Core',
  'Plus',
  'One',
  'Flex',
];
const STATUSES: readonly Order['status'][] = [
  'open',
  'shipped',
  'paid',
  'paid',
  'paid',
  'cancelled',
];

function pick<T>(next: () => number, items: readonly T[]): T {
  return items[Math.floor(next() * items.length)] as T;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function isoDate(next: () => number, fromYear: number, toYear: number): string {
  const year = fromYear + Math.floor(next() * (toYear - fromYear + 1));
  return `${String(year)}-${pad(1 + Math.floor(next() * 12), 2)}-${pad(1 + Math.floor(next() * 28), 2)}`;
}

/** The local date `days` days before `until`, as `YYYY-MM-DD`. */
function daysBefore(until: Date, days: number): string {
  const d = new Date(until.getFullYear(), until.getMonth(), until.getDate() - days);
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
}

/** How far back the sample orders go, in days. */
const ORDER_HISTORY_DAYS = 3 * 365;

/**
 * The CRM sample data, generated deterministically from `seed`: 200 customers, 1,500 orders and
 * 60 products by default. Orders fall in the three years up to `until` (today), never later.
 * The same seed and `until` always give the same data.
 */
export function seedData(
  seed = 2026,
  counts = { customers: 200, orders: 1500, products: 60 },
  until = new Date(),
): SeedData {
  const next = random(seed);
  const products: Product[] = Array.from({ length: counts.products }, (_, i) => {
    const category = CATEGORIES[i % CATEGORIES.length] ?? 'Hardware';
    return {
      id: `P-${pad(i + 1, 3)}`,
      name: `${category} ${pick(next, PRODUCT_WORDS)} ${String(1 + (i % 9))}`,
      category,
      price: Math.round(20 + next() * 1980),
    };
  });
  const customers: Customer[] = Array.from({ length: counts.customers }, (_, i) => {
    const business = next() < 0.7;
    const [city, country] = pick(next, CITIES);
    const name = business
      ? `${pick(next, COMPANIES)} ${pick(next, SUFFIXES)}`
      : `${pick(next, FIRST)} ${pick(next, LAST)}`;
    const handle = name
      .toLowerCase()
      .replace(/[^a-z]+/g, '.')
      .replace(/^\.|\.$/g, '');
    return {
      id: `C-${pad(i + 1, 4)}`,
      kind: business ? 'business' : 'person',
      name,
      email: `${handle}@example.com`,
      phone: `+49 30 ${pad(Math.floor(next() * 10_000_000), 7)}`,
      city,
      country,
      segment: business ? (next() < 0.3 ? 'enterprise' : 'smb') : 'consumer',
      creditLimit: business ? Math.round(next() * 50) * 1000 : Math.round(next() * 10) * 500,
      active: next() < 0.85,
      since: isoDate(next, 2015, 2025),
      notes: '',
    };
  });
  const orders: Order[] = Array.from({ length: counts.orders }, (_, i) => {
    const customer = pick(next, customers);
    const lines: OrderLine[] = Array.from({ length: 1 + Math.floor(next() * 4) }, () => {
      const product = pick(next, products);
      return {
        productId: product.id,
        quantity: 1 + Math.floor(next() * 9),
        unitPrice: product.price,
      };
    });
    return {
      id: `O-${pad(i + 1, 5)}`,
      customerId: customer.id,
      date: daysBefore(until, Math.floor(next() * ORDER_HISTORY_DAYS)),
      status: pick(next, STATUSES),
      lines,
    };
  });
  return { customers, orders, products };
}
