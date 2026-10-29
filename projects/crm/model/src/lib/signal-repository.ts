import { computed, Signal, signal, untracked } from '@angular/core';
import {
  Customer,
  CustomerDraft,
  CustomerRepository,
  Order,
  Product,
  validateCustomer,
} from './model';
import { SeedData } from './seed';

/** A change a {@link SignalRepository} asks its subclass to store. */
export type RepositoryChange =
  | { readonly kind: 'customer'; readonly customer: Customer }
  | { readonly kind: 'deleteCustomers'; readonly ids: readonly string[] }
  | { readonly kind: 'order'; readonly order: Order };

/**
 * A repository that keeps the data in signals and lets a subclass load and store it. Both data
 * modules extend it: `crm.data.memory` over `StorageService`, `crm.data.rest` over HTTP.
 */
export abstract class SignalRepository implements CustomerRepository {
  abstract readonly name: string;
  private readonly data = signal<SeedData>({ customers: [], orders: [], products: [] });
  private readonly isLoaded = signal(false);
  private loading: Promise<void> | null = null;
  private nextId = 0;

  readonly customers: Signal<readonly Customer[]> = computed(() => this.data().customers);
  readonly orders: Signal<readonly Order[]> = computed(() => this.data().orders);
  readonly products: Signal<readonly Product[]> = computed(() => this.data().products);
  readonly loaded: Signal<boolean> = this.isLoaded.asReadonly();

  /** Reads everything from the source. */
  protected abstract fetchAll(): Promise<SeedData>;
  /** Stores one change at the source. */
  protected abstract store(change: RepositoryChange): Promise<void>;

  load(): Promise<void> {
    this.loading ??= this.refresh();
    return this.loading;
  }

  async refresh(): Promise<void> {
    const data = await this.fetchAll();
    this.nextId = Math.max(0, ...data.customers.map((c) => Number(c.id.slice(2)) || 0));
    untracked(() => {
      this.data.set(data);
      this.isLoaded.set(true);
    });
  }

  async createCustomer(draft: CustomerDraft): Promise<Customer> {
    await this.load();
    const customer: Customer = { ...draft, id: `C-${String(++this.nextId).padStart(4, '0')}` };
    return this.saveCustomer(customer);
  }

  async saveCustomer(customer: Customer): Promise<Customer> {
    const errors = Object.values(validateCustomer(customer));
    if (errors.length) throw new Error(errors.join(' '));
    await this.store({ kind: 'customer', customer });
    this.update((data) => {
      const exists = data.customers.some((c) => c.id === customer.id);
      return {
        ...data,
        customers: exists
          ? data.customers.map((c) => (c.id === customer.id ? customer : c))
          : [...data.customers, customer],
      };
    });
    return customer;
  }

  async deleteCustomers(ids: readonly string[]): Promise<void> {
    await this.store({ kind: 'deleteCustomers', ids });
    const gone = new Set(ids);
    this.update((data) => ({
      ...data,
      customers: data.customers.filter((c) => !gone.has(c.id)),
      orders: data.orders.filter((o) => !gone.has(o.customerId)),
    }));
  }

  async moveOrder(orderId: string, customerId: string): Promise<void> {
    const order = untracked(this.orders).find((o) => o.id === orderId);
    if (!order) throw new Error(`No order ${orderId}.`);
    const moved = { ...order, customerId };
    await this.store({ kind: 'order', order: moved });
    this.update((data) => ({
      ...data,
      orders: data.orders.map((o) => (o.id === orderId ? moved : o)),
    }));
  }

  private update(change: (data: SeedData) => SeedData): void {
    untracked(() => {
      this.data.update(change);
    });
  }
}
