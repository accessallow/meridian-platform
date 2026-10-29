import { effect, Injector, linkedSignal, untracked } from '@angular/core';
import { CallbackKeys } from '@meridian/actions';
import { AbstractLookup, InstanceContent } from '@meridian/core';
import {
  BeanNode,
  BeanSchema,
  ChildFactory,
  Children,
  Node,
  NodeTransfer,
  property,
  propertySet,
  Subscribable,
} from '@meridian/nodes';
import {
  Customer,
  CUSTOMER_ACTIONS_FOLDER,
  CustomerRepository,
  money,
  Order,
  orderTotal,
  Product,
} from '@crm/model';

/** The id of the action that opens a customer's editor (`crm.editor`). */
export const OPEN_CUSTOMER_ACTION = 'crm.customer.open';

const CUSTOMER_SCHEMA: BeanSchema<Customer> = {
  nameKey: 'name',
  token: Customer,
  icon: (c) => (c.kind === 'business' ? 'users' : 'info'),
  shortDescription: (c) => `${c.name}, ${c.city}`,
  categories: [
    { id: 'general', displayName: 'General' },
    { id: 'contact', displayName: 'Contact' },
    { id: 'sales', displayName: 'Sales' },
  ],
  properties: [
    { key: 'name', displayName: 'Name', category: 'general' },
    {
      key: 'kind',
      displayName: 'Kind',
      category: 'general',
      options: [
        { value: 'business', label: 'Business' },
        { value: 'person', label: 'Person' },
      ],
    },
    { key: 'id', displayName: 'Id', category: 'general', readOnly: true },
    { key: 'email', displayName: 'E-mail', category: 'contact' },
    { key: 'phone', displayName: 'Phone', category: 'contact' },
    { key: 'city', displayName: 'City', category: 'contact' },
    { key: 'country', displayName: 'Country', category: 'contact' },
    {
      key: 'segment',
      displayName: 'Segment',
      category: 'sales',
      options: [
        { value: 'enterprise', label: 'Enterprise' },
        { value: 'smb', label: 'Small business' },
        { value: 'consumer', label: 'Consumer' },
      ],
    },
    {
      key: 'creditLimit',
      displayName: 'Credit limit',
      category: 'sales',
      attrs: { min: 0, step: 500 },
      validate: (value) => {
        if (value < 0) throw new Error('The credit limit cannot be negative.');
      },
    },
    { key: 'active', displayName: 'Active', category: 'sales' },
    { key: 'since', displayName: 'Customer since', category: 'sales' },
    { key: 'notes', displayName: 'Notes', category: 'general' },
  ],
};

const PRODUCT_SCHEMA: BeanSchema<Product> = {
  nameKey: 'name',
  token: Product,
  icon: 'file',
  properties: [
    { key: 'name', displayName: 'Name', readOnly: true },
    { key: 'category', displayName: 'Category', readOnly: true },
    { key: 'price', displayName: 'Price', readOnly: true, format: (p) => money(p) },
    { key: 'id', displayName: 'Id', readOnly: true },
  ],
};

/**
 * Keys that follow a signal: each change of `read()` emits a new key list. The effect lives
 * until the children are disposed.
 */
class SignalKeys<K> extends ChildFactory<K> {
  constructor(
    private readonly injector: Injector,
    private readonly read: () => readonly K[] | null,
    private readonly id: (key: K) => unknown,
    private readonly create: (key: K) => Node,
  ) {
    super();
  }

  createKeys(): Subscribable<readonly K[]> {
    return {
      subscribe: (observer) => {
        const ref = effect(
          () => {
            const keys = this.read();
            if (keys) {
              untracked(() => {
                observer.next(keys);
              });
            }
          },
          { injector: this.injector, manualCleanup: true },
        );
        return {
          unsubscribe: () => {
            ref.destroy();
          },
        };
      },
    };
  }

  createNode(key: K): Node {
    return this.create(key);
  }

  override keyId(key: K): unknown {
    return this.id(key);
  }
}

/** An order: dragged onto another customer, it moves there. */
export class OrderNode extends Node {
  constructor(readonly order: Order) {
    const content = new InstanceContent();
    content.add(order, Order);
    const total = orderTotal(order);
    super({
      displayName: `${order.id} · ${order.date}`,
      shortDescription: `${order.status}, ${money(total)}`,
      icon: 'file',
      lookup: new AbstractLookup(content),
      propertySets: [
        propertySet('order', 'Order', [
          property({ id: 'id', displayName: 'Id', value: () => order.id }),
          property({ id: 'date', displayName: 'Date', value: () => order.date }),
          property({ id: 'status', displayName: 'Status', value: () => order.status }),
          property({ id: 'total', displayName: 'Total', value: () => money(total) }),
          property({ id: 'lines', displayName: 'Lines', value: () => order.lines.length }),
        ]),
      ],
    });
  }

  override canCut(): boolean {
    return true;
  }
}

/** A customer, with its orders as children. Edits go to the repository. */
export class CustomerNode extends BeanNode<Customer> {
  constructor(
    readonly customerId: string,
    initial: Customer,
    private readonly repository: CustomerRepository,
    injector: Injector,
  ) {
    const bean = linkedSignal(
      () => repository.customers().find((c) => c.id === customerId) ?? initial,
    );
    super(bean, CUSTOMER_SCHEMA, {
      children: Children.create(
        new SignalKeys(
          injector,
          () => repository.orders().filter((o) => o.customerId === customerId),
          (o: Order) => `${o.id}:${o.date}:${o.status}`,
          (o: Order) => new OrderNode(o),
        ),
        { async: true },
      ),
      actions: [
        OPEN_CUSTOMER_ACTION,
        null,
        { folder: CUSTOMER_ACTIONS_FOLDER },
        null,
        `meridian.${CallbackKeys.delete}`,
        `meridian.${CallbackKeys.rename}`,
      ],
      preferredAction: OPEN_CUSTOMER_ACTION,
      onChange: (next) => repository.saveCustomer(next as Customer).then(() => undefined),
    });
  }

  override canRename(): boolean {
    return true;
  }

  override async setName(name: string): Promise<void> {
    if (!name.trim()) throw new Error('Enter a name.');
    await this.repository.saveCustomer({ ...this.bean(), name: name.trim() });
  }

  override canDestroy(): boolean {
    return true;
  }

  override async destroy(): Promise<void> {
    await this.repository.deleteCustomers([this.customerId]);
    await super.destroy();
  }

  override canDrop(transfer: NodeTransfer): boolean {
    return (
      transfer.operation === 'move' &&
      transfer.nodes.length > 0 &&
      transfer.nodes.every((n) => n instanceof OrderNode && n.order.customerId !== this.customerId)
    );
  }

  override async drop(transfer: NodeTransfer): Promise<void> {
    for (const node of transfer.nodes) {
      if (node instanceof OrderNode)
        await this.repository.moveOrder(node.order.id, this.customerId);
    }
  }
}

/** The tree of a repository: Customers (sorted by name) and Products. */
export function crmTree(repository: CustomerRepository, injector: Injector) {
  void repository.load();
  const customers = new Node({
    displayName: 'Customers',
    icon: 'users',
    children: Children.create(
      new SignalKeys(
        injector,
        () =>
          repository.loaded()
            ? [...repository.customers()].sort((a, b) => a.name.localeCompare(b.name))
            : null,
        (c: Customer) => c.id,
        (c: Customer) => new CustomerNode(c.id, c, repository, injector),
      ),
      { async: true },
    ),
  });
  const products = new Node({
    displayName: 'Products',
    icon: 'folder',
    children: Children.create(
      new SignalKeys(
        injector,
        () => (repository.loaded() ? repository.products() : null),
        (p: Product) => p.id,
        (p: Product) => new BeanNode(p, PRODUCT_SCHEMA),
      ),
      { async: true },
    ),
  });
  const root = new Node({
    displayName: `CRM (${repository.name})`,
    icon: 'folder',
    children: Children.array(customers, products),
  });
  return { root, customers, products };
}
