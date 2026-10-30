import { Signal } from '@angular/core';
import { capability } from '@meridian/core';

/** A CRM customer: a business or a person. */
export interface Customer {
  readonly id: string;
  readonly kind: 'business' | 'person';
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly city: string;
  readonly country: string;
  readonly segment: 'enterprise' | 'smb' | 'consumer';
  /** In whole currency units. */
  readonly creditLimit: number;
  readonly active: boolean;
  /** ISO date (`YYYY-MM-DD`). */
  readonly since: string;
  readonly notes: string;
}

/** One line of an order. */
export interface OrderLine {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPrice: number;
}

/** An order of a customer. */
export interface Order {
  readonly id: string;
  readonly customerId: string;
  /** ISO date (`YYYY-MM-DD`). */
  readonly date: string;
  readonly status: 'open' | 'shipped' | 'paid' | 'cancelled';
  readonly lines: readonly OrderLine[];
}

/** A product that orders contain. */
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly price: number;
}

/** Lookup key of customers: nodes, editors and the global context carry them. */
export const Customer = capability<Customer>('crm.Customer');
/** Lookup key of orders. */
export const Order = capability<Order>('crm.Order');
/** Lookup key of products. */
export const Product = capability<Product>('crm.Product');

/** What creating a customer needs. */
export type CustomerDraft = Omit<Customer, 'id'>;

/**
 * Where CRM data comes from: the capability every CRM module uses, and the only one they share.
 * `crm.data.memory` provides it (IndexedDB); enabling `crm.data.rest` replaces it live.
 * Every collection is a signal.
 */
export interface CustomerRepository {
  /** Shown in the UI, for example "IndexedDB" or "REST API". */
  readonly name: string;
  readonly customers: Signal<readonly Customer[]>;
  readonly orders: Signal<readonly Order[]>;
  readonly products: Signal<readonly Product[]>;
  /** Whether the data is loaded. */
  readonly loaded: Signal<boolean>;
  /** Loads the data (once; later calls return the same promise). */
  load(): Promise<void>;
  /** Reloads the data from the source. */
  refresh(): Promise<void>;
  createCustomer(draft: CustomerDraft): Promise<Customer>;
  saveCustomer(customer: Customer): Promise<Customer>;
  deleteCustomers(ids: readonly string[]): Promise<void>;
  /** Moves an order to another customer. */
  moveOrder(orderId: string, customerId: string): Promise<void>;
}

/** Lookup key of the repository. */
export const CustomerRepository = capability<CustomerRepository>('crm.CustomerRepository');

/**
 * Opens customers in their editor. `crm.editor` provides it, so other modules (Quick Search,
 * the New Customer wizard) can open customers without depending on the editor.
 */
export interface CustomerOpener {
  open(customer: Customer): Promise<void>;
}

/** Lookup key of the customer opener. */
export const CustomerOpener = capability<CustomerOpener>('crm.CustomerOpener');

/** The MIME type of customer documents. */
export const CUSTOMER_MIME_TYPE = 'text/x-crm-customer+json';

/** The folder of actions on customers that explorer nodes show in their context menus. */
export const CUSTOMER_ACTIONS_FOLDER = 'Crm/Customer/Actions';

/** The folder of actions on orders that explorer nodes show in their context menus. */
export const ORDER_ACTIONS_FOLDER = 'Crm/Order/Actions';

/** The folder of actions in the context menu of the Customers folder, such as New Customer. */
export const CUSTOMER_LIST_ACTIONS_FOLDER = 'Crm/Customers/Actions';

/** An order's total. */
export function orderTotal(order: Order): number {
  return order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

/** Formats an amount as currency. */
export function money(amount: number): string {
  return amount.toLocaleString('en', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  });
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with a customer, by field. Empty when it is valid. */
export function validateCustomer(customer: Partial<Customer>): Readonly<Record<string, string>> {
  const errors: Record<string, string> = {};
  if (!customer.name?.trim()) errors['name'] = 'Enter a name.';
  if (customer.email && !EMAIL.test(customer.email))
    errors['email'] = 'Enter a valid e-mail address.';
  if (customer.creditLimit !== undefined && !(customer.creditLimit >= 0)) {
    errors['creditLimit'] = 'The credit limit cannot be negative.';
  }
  if (customer.since && !/^\d{4}-\d{2}-\d{2}$/.test(customer.since)) {
    errors['since'] = 'Use the format YYYY-MM-DD.';
  }
  return errors;
}

/** Whether `value` is a well-formed customer (for parsing documents). */
export function isCustomer(value: unknown): value is Customer {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['id'] === 'string' &&
    (v['kind'] === 'business' || v['kind'] === 'person') &&
    typeof v['name'] === 'string' &&
    typeof v['email'] === 'string' &&
    typeof v['phone'] === 'string' &&
    typeof v['city'] === 'string' &&
    typeof v['country'] === 'string' &&
    (v['segment'] === 'enterprise' || v['segment'] === 'smb' || v['segment'] === 'consumer') &&
    typeof v['creditLimit'] === 'number' &&
    typeof v['active'] === 'boolean' &&
    typeof v['since'] === 'string' &&
    typeof v['notes'] === 'string'
  );
}
