import { inject, InjectionToken } from '@angular/core';
import { defineModule } from '@meridian/core';
import {
  Customer,
  CustomerRepository,
  Order,
  Product,
  RepositoryChange,
  SeedData,
  seedData,
  SignalRepository,
} from '@crm/model';

/** A minimal HTTP client: method, path and JSON body in, JSON out. */
export interface RestTransport {
  request(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<unknown>;
}

/**
 * A tiny in-page REST server for the demo: it answers like `/api/customers`, `/api/orders` and
 * `/api/products` would, with JSON round trips and a little latency. Its data is a different
 * seed from the IndexedDB repository, so the swap is visible.
 */
export class MockRestServer implements RestTransport {
  private data: { customers: Customer[]; orders: Order[]; products: Product[] };

  constructor(
    private readonly latencyMs = 120,
    seed = 7,
  ) {
    const generated = seedData(seed);
    this.data = {
      customers: [...generated.customers],
      orders: [...generated.orders],
      products: [...generated.products],
    };
  }

  async request(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<unknown> {
    await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
    const [, , collection, id] = path.split('?')[0]?.split('/') ?? [];
    if (
      method === 'GET' &&
      (collection === 'customers' || collection === 'orders' || collection === 'products')
    ) {
      return json(this.data[collection]);
    }
    if (method === 'PUT' && collection === 'customers' && id) {
      const customer = json(body as Customer);
      this.data.customers = [...this.data.customers.filter((c) => c.id !== id), customer];
      return customer;
    }
    if (method === 'PUT' && collection === 'orders' && id) {
      const order = json(body as Order);
      this.data.orders = this.data.orders.map((o) => (o.id === id ? order : o));
      return order;
    }
    if (method === 'DELETE' && collection === 'customers') {
      const ids = new Set(
        new URLSearchParams(path.split('?')[1] ?? '').get('ids')?.split(',') ?? [],
      );
      this.data.customers = this.data.customers.filter((c) => !ids.has(c.id));
      this.data.orders = this.data.orders.filter((o) => !ids.has(o.customerId));
      return null;
    }
    throw new Error(`404 ${method} ${path}`);
  }
}

/** The REST transport. The default is the in-page mock server; provide a real client instead. */
export const REST_TRANSPORT = new InjectionToken<RestTransport>('REST_TRANSPORT', {
  providedIn: 'root',
  factory: () => new MockRestServer(),
});

/** The repository over the REST API. */
export class RestCustomerRepository extends SignalRepository {
  readonly name = 'REST API';
  private readonly transport = inject(REST_TRANSPORT);

  protected async fetchAll(): Promise<SeedData> {
    const [customers, orders, products] = await Promise.all([
      this.transport.request('GET', '/api/customers'),
      this.transport.request('GET', '/api/orders'),
      this.transport.request('GET', '/api/products'),
    ]);
    return {
      customers: customers as Customer[],
      orders: orders as Order[],
      products: products as Product[],
    };
  }

  protected async store(change: RepositoryChange): Promise<void> {
    if (change.kind === 'customer') {
      await this.transport.request('PUT', `/api/customers/${change.customer.id}`, change.customer);
    } else if (change.kind === 'order') {
      await this.transport.request('PUT', `/api/orders/${change.order.id}`, change.order);
    } else {
      await this.transport.request('DELETE', `/api/customers?ids=${change.ids.join(',')}`);
    }
  }
}

/**
 * The `crm.data.rest` module, disabled by default. Enabling it (Plugin Manager › Installed)
 * replaces the IndexedDB repository through `supersedes`, live: every view follows the lookup.
 */
export const dataRestModule = defineModule({
  id: 'crm.data.rest',
  displayName: 'CRM Data (REST API)',
  description: 'CustomerRepository over a mock REST API (disabled by default).',
  version: '0.1.0',
  enabledByDefault: false,
  dependencies: { 'meridian.core': '^0.1.0', 'crm.model': '^0.1.0' },
  services: [
    {
      id: 'crm.data.rest.repository',
      token: CustomerRepository,
      useClass: RestCustomerRepository,
      position: 50,
      supersedes: ['crm.data.memory.repository'],
    },
  ],
});
