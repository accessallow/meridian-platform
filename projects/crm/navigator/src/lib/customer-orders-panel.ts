import { Component, computed, input } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { Customer, CustomerRepository, money, Order, orderTotal } from '@crm/model';

/**
 * The Navigator panel of a customer: its orders and totals. It reads the selected customer from
 * its `context` (the global context's customers) and the orders from the repository, and knows
 * nothing about the explorer: selection decouples them.
 */
@Component({
  selector: 'crm-customer-orders-panel',
  template: `
    @if (customer(); as c) {
      <h3>{{ c.name }}</h3>
      <dl class="totals">
        <dt>Orders</dt>
        <dd>{{ orders().length }}</dd>
        <dt>Total</dt>
        <dd class="total">{{ format(total()) }}</dd>
        <dt>Open</dt>
        <dd>{{ open() }}</dd>
      </dl>
      <table aria-label="Orders">
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Date</th>
            <th scope="col">Status</th>
            <th scope="col" class="amount">Total</th>
          </tr>
        </thead>
        <tbody>
          @for (order of orders(); track order.id) {
            <tr>
              <th scope="row">{{ order.id }}</th>
              <td>{{ order.date }}</td>
              <td>{{ order.status }}</td>
              <td class="amount">{{ format(totalOf(order)) }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4">No orders.</td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
    }
    h3 {
      margin: 0 0 var(--mp-space-2);
      font-size: var(--mp-font-size);
    }
    .totals {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--mp-space-1) var(--mp-space-3);
      margin: 0 0 var(--mp-space-3);
    }
    dt {
      color: var(--mp-color-text-muted);
    }
    dd {
      margin: 0;
    }
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--mp-space-1) var(--mp-space-2);
      text-align: start;
      font-weight: normal;
      border-block-end: 1px solid var(--mp-color-border);
    }
    thead th {
      font-weight: 600;
    }
    .amount {
      text-align: end;
    }
  `,
})
export class CustomerOrdersPanel {
  /** The customers in the global context (the Navigator passes them). */
  readonly context = input<readonly unknown[]>([]);
  private readonly repository = lookupSignal(CustomerRepository);

  protected readonly customer = computed(() => this.context()[0] as Customer | undefined);
  protected readonly orders = computed((): readonly Order[] => {
    const id = this.customer()?.id;
    return (this.repository()?.orders() ?? [])
      .filter((o) => o.customerId === id)
      .sort((a, b) => b.date.localeCompare(a.date));
  });
  protected readonly total = computed(() => this.orders().reduce((s, o) => s + orderTotal(o), 0));
  protected readonly open = computed(() => this.orders().filter((o) => o.status === 'open').length);

  protected totalOf(order: Order): number {
    return orderTotal(order);
  }

  protected format(amount: number): string {
    return money(amount);
  }
}
