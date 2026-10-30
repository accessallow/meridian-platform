import { inject, Injector } from '@angular/core';
import {
  defineAction,
  fuzzyMatch,
  quickSearchProvider,
  QuickSearchItem,
  QuickSearchProvider,
  registerActions,
  submenu,
} from '@meridian/actions';
import { DefaultLookup, defineModule, mergeLayers } from '@meridian/core';
import { DialogDisplayer, registerTemplates, templateCategory } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import {
  Customer,
  CUSTOMER_ACTIONS_FOLDER,
  CUSTOMER_LIST_ACTIONS_FOLDER,
  CustomerOpener,
  CustomerRepository,
  money,
  orderTotal,
} from '@crm/model';

const tasks = () => import('./crm-tasks');
const wizard = () => import('./new-customer');
const MENU = 'Menu/Customers';
const TOOLBAR = 'Toolbars/CRM';

/** File › New Customer…: the New Customer wizard. */
export const newCustomerAction = defineAction({
  id: 'crm.customer.new',
  category: 'Customers',
  displayName: 'New &Customer…',
  icon: 'plus',
  keybinding: 'Ctrl+Alt+C',
  keywords: ['create', 'add', 'customer'],
  references: [
    { path: MENU, position: 100 },
    { path: TOOLBAR, position: 100 },
    { path: CUSTOMER_LIST_ACTIONS_FOLDER, position: 100 },
  ],
  perform: () => {
    const lookup = inject(DefaultLookup);
    const notifications = inject(NotificationService);
    const dialogs = inject(DialogDisplayer);
    return wizard()
      .then((m) => dialogs.runWizard(m.newCustomerWizard(lookup, notifications)))
      .then(() => undefined);
  },
});

/**
 * Delete Customer (Customers menu): one or many, after a confirmation. In context menus the
 * standard Delete does the same through the nodes.
 */
export const deleteCustomerAction = defineAction<Customer>({
  id: 'crm.customer.delete',
  category: 'Customers',
  displayName: '&Delete Customer',
  icon: 'delete',
  context: { key: Customer, cardinality: 'many' },
  references: [{ path: MENU, position: 300 }],
  perform: (customers) => {
    const injector = inject(Injector);
    return tasks().then((m) => m.deleteCustomers(injector, customers));
  },
});

/** Export to CSV: many customers, with progress, cancellable, into the Output tab "Export". */
export const exportCustomersAction = defineAction<Customer>({
  id: 'crm.customer.export',
  category: 'Customers',
  displayName: '&Export to CSV',
  icon: 'arrow-down',
  context: { key: Customer, cardinality: 'many' },
  references: [
    { path: MENU, position: 400 },
    { path: TOOLBAR, position: 200 },
    { path: CUSTOMER_ACTIONS_FOLDER, position: 200 },
  ],
  perform: (customers) => {
    const injector = inject(Injector);
    return tasks().then((m) => m.exportCustomers(injector, customers));
  },
});

/** Refresh: reloads the customers from their source. */
export const refreshCustomersAction = defineAction({
  id: 'crm.customers.refresh',
  category: 'Customers',
  displayName: '&Refresh Customers',
  icon: 'refresh',
  keybinding: 'Ctrl+Alt+R',
  references: [
    { path: MENU, position: 500 },
    { path: TOOLBAR, position: 300 },
  ],
  perform: () => {
    const injector = inject(Injector);
    return tasks().then((m) => m.refreshCustomers(injector));
  },
});

/** Quick Search over customers by name, e-mail and city; opens the customer. */
export class CustomerSearch implements QuickSearchProvider {
  private readonly lookup = inject(DefaultLookup);

  async search(query: string): Promise<readonly QuickSearchItem[]> {
    const repository = this.lookup.lookup(CustomerRepository);
    if (!repository || !query.trim()) return [];
    await repository.load();
    return repository.customers().flatMap((customer) => {
      const match =
        fuzzyMatch(query, customer.name) ?? fuzzyMatch(query, `${customer.email} ${customer.city}`);
      if (!match) return [];
      return [
        {
          id: customer.id,
          title: customer.name,
          detail: `${customer.id} · ${customer.city}`,
          icon: 'users',
          score: match.score,
          ranges: fuzzyMatch(query, customer.name)?.ranges ?? [],
          run: () => this.lookup.lookup(CustomerOpener)?.open(customer),
        },
      ];
    });
  }
}

/** Quick Search over orders by id; opens the order's customer. */
export class OrderSearch implements QuickSearchProvider {
  private readonly lookup = inject(DefaultLookup);

  async search(query: string): Promise<readonly QuickSearchItem[]> {
    const repository = this.lookup.lookup(CustomerRepository);
    const q = query.trim().toUpperCase();
    if (!repository || q.length < 2) return [];
    await repository.load();
    return repository.orders().flatMap((order) => {
      if (!order.id.includes(q)) return [];
      const customer = repository.customers().find((c) => c.id === order.customerId);
      if (!customer) return [];
      return [
        {
          id: order.id,
          title: `${order.id} · ${customer.name}`,
          detail: `${order.date} · ${order.status} · ${money(orderTotal(order))}`,
          icon: 'file',
          score: q === order.id ? 100 : 10,
          run: () => this.lookup.lookup(CustomerOpener)?.open(customer),
        },
      ];
    });
  }
}

/**
 * The `crm.actions` module: the Customers menu and CRM toolbar, New Customer (also File › New…
 * › CRM › Customer), Delete Customer, Export to CSV, Refresh, an Eclipse-like key binding, and
 * Quick Search over customers and orders.
 */
export const crmActionsModule = defineModule({
  id: 'crm.actions',
  displayName: 'CRM Actions',
  description: 'New Customer wizard, Delete, Export to CSV, Refresh and Quick Search.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.dialogs': '^0.1.0',
    'meridian.progress': '^0.1.0',
    'meridian.output': '^0.1.0',
    'meridian.notifications': '^0.1.0',
    'crm.model': '^0.1.0',
  },
  layer: mergeLayers(
    { Menu: [submenu('Customers', '&Customers', 400)], Toolbars: [submenu('CRM', 'CRM', 400)] },
    registerActions(
      newCustomerAction,
      deleteCustomerAction,
      exportCustomersAction,
      refreshCustomersAction,
    ),
    { 'Keymaps/eclipse': [{ id: 'crm.customer.new', attrs: { keys: 'Ctrl+Alt+Shift+C' } }] },
    {
      QuickSearch: [
        quickSearchProvider('crm.customers', {
          category: 'Customers',
          position: 50,
          provider: () => CustomerSearch,
        }),
        quickSearchProvider('crm.orders', {
          category: 'Orders',
          position: 60,
          provider: () => OrderSearch,
        }),
      ],
    },
    templateCategory('crm', 'CRM', 50),
    registerTemplates({
      id: 'customer',
      category: 'crm',
      displayName: 'Customer',
      description: 'A business or a person, added to the customer repository.',
      icon: 'users',
      position: 100,
      wizard: () =>
        wizard().then(
          (m) => () => m.newCustomerWizard(inject(DefaultLookup), inject(NotificationService)),
        ),
    }),
  ),
});
