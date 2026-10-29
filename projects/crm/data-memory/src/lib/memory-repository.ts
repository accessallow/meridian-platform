import { inject, untracked } from '@angular/core';
import { defineModule, StorageService } from '@meridian/core';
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

const NAMESPACE = 'crm.data.memory';

/**
 * The repository stored through `StorageService` (IndexedDB in CRM Studio): one record each for
 * the customers, the orders and the products, so the first start writes only three records. An
 * empty store is seeded with the sample data.
 */
export class MemoryCustomerRepository extends SignalRepository {
  readonly name = 'IndexedDB';
  private readonly storage = inject(StorageService);

  protected async fetchAll(): Promise<SeedData> {
    const [customers, orders, products] = await Promise.all(
      ['customers', 'orders', 'products'].map((key) => this.storage.get(NAMESPACE, key)),
    );
    if (Array.isArray(customers) && Array.isArray(orders) && Array.isArray(products)) {
      return {
        customers: customers as Customer[],
        orders: orders as Order[],
        products: products as Product[],
      };
    }
    const seed = seedData();
    await this.storage.set(NAMESPACE, 'customers', seed.customers);
    await this.storage.set(NAMESPACE, 'orders', seed.orders);
    await this.storage.set(NAMESPACE, 'products', seed.products);
    return seed;
  }

  protected async store(change: RepositoryChange): Promise<void> {
    const customers = untracked(this.customers);
    const orders = untracked(this.orders);
    switch (change.kind) {
      case 'customer': {
        const { customer } = change;
        await this.storage.set(NAMESPACE, 'customers', [
          ...customers.filter((c) => c.id !== customer.id),
          customer,
        ]);
        return;
      }
      case 'order':
        await this.storage.set(
          NAMESPACE,
          'orders',
          orders.map((o) => (o.id === change.order.id ? change.order : o)),
        );
        return;
      case 'deleteCustomers': {
        const gone = new Set(change.ids);
        await this.storage.set(
          NAMESPACE,
          'customers',
          customers.filter((c) => !gone.has(c.id)),
        );
        await this.storage.set(
          NAMESPACE,
          'orders',
          orders.filter((o) => !gone.has(o.customerId)),
        );
      }
    }
  }
}

/** The `crm.data.memory` module: the default `CustomerRepository`, kept in IndexedDB. */
export const dataMemoryModule = defineModule({
  id: 'crm.data.memory',
  displayName: 'CRM Data (IndexedDB)',
  description: 'CustomerRepository stored in IndexedDB.',
  version: '0.1.0',
  dependencies: { 'meridian.core': '^0.1.0', 'crm.model': '^0.1.0' },
  services: [
    {
      id: 'crm.data.memory.repository',
      token: CustomerRepository,
      useClass: MemoryCustomerRepository,
      position: 100,
    },
  ],
});
