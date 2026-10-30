import { Component, computed, inject } from '@angular/core';
import { lookupSignal } from '@meridian/core';
import { MultiViewElementContext } from '@meridian/resources';
import { CustomerRepository, isCustomer, money, orderTotal } from '@crm/model';
import { BarChart } from './charts';
import { period, revenueByMonth } from './sales';

/**
 * The Insights element the plugin adds to the customer editor (another module's MultiView):
 * the customer's totals and revenue per month.
 */
@Component({
  selector: 'crm-customer-insights',
  imports: [BarChart],
  template: `
    @if (customerId(); as id) {
      <dl class="figures">
        <dt>Orders</dt>
        <dd>{{ orders().length }}</dd>
        <dt>Revenue</dt>
        <dd>{{ format(revenue()) }}</dd>
        <dt>Average order</dt>
        <dd>{{ format(orders().length ? revenue() / orders().length : 0) }}</dd>
        <dt>Last order</dt>
        <dd>{{ last() }}</dd>
      </dl>
      <crm-bar-chart title="Revenue, last 12 months" [bars]="byMonth()" />
    } @else {
      <p>The document is not a valid customer.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-4);
    }
    .figures {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: var(--mp-space-2) var(--mp-space-4);
    }
    dt {
      color: var(--mp-color-text-muted);
    }
    dd {
      margin: 0;
    }
  `,
})
export class CustomerInsights {
  private readonly data = inject(MultiViewElementContext).dataObject;
  private readonly repository = lookupSignal(CustomerRepository);

  protected readonly customerId = computed(() => {
    try {
      const value: unknown = JSON.parse(this.data.text() ?? '');
      return isCustomer(value) ? value.id : null;
    } catch {
      return null;
    }
  });
  protected readonly orders = computed(() =>
    (this.repository()?.orders() ?? []).filter((o) => o.customerId === this.customerId()),
  );
  protected readonly revenue = computed(() => this.orders().reduce((s, o) => s + orderTotal(o), 0));
  protected readonly last = computed(
    () => [...this.orders()].sort((a, b) => b.date.localeCompare(a.date))[0]?.date ?? '—',
  );
  protected readonly byMonth = computed(() => revenueByMonth(this.orders(), period(12)));

  protected format(amount: number): string {
    return money(amount);
  }
}
