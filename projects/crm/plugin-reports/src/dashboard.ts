import { Component, computed, inject } from '@angular/core';
import { lookupSignal, PreferencesService } from '@meridian/core';
import { CustomerRepository, money, Order, orderTotal } from '@crm/model';
import { BarChart, revenueByMonth } from './charts';

/** The plugin's preferences, which its Reports options panel edits. */
export function reportPreferences(preferences: PreferencesService) {
  const prefs = preferences.forModule('crm.reports');
  return {
    months: prefs.get('months', 12),
    includeCancelled: prefs.get('includeCancelled', false),
  };
}

/**
 * The Sales Dashboard: revenue per month, orders per status and the top customers, as SVG
 * charts over the repository's data. It follows the repository live.
 */
@Component({
  selector: 'crm-sales-dashboard',
  imports: [BarChart],
  template: `
    <h1>Sales Dashboard</h1>
    @if (repository(); as repo) {
      <p class="summary">
        {{ orders().length }} orders · {{ format(revenue()) }} · data from {{ repo.name }}
      </p>
      <div class="charts">
        <crm-bar-chart [title]="'Revenue, last ' + months() + ' months'" [bars]="byMonth()" />
        <crm-bar-chart
          title="Orders by status"
          [bars]="byStatus()"
          [horizontal]="true"
          [currency]="false"
        />
        <crm-bar-chart title="Top customers" [bars]="top()" [horizontal]="true" />
      </div>
    } @else {
      <p>No customer repository is enabled.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      block-size: 100%;
      overflow: auto;
      padding: var(--mp-space-4);
      background: var(--mp-color-surface);
    }
    h1 {
      margin: 0 0 var(--mp-space-2);
      font-size: 1.3em;
    }
    .summary {
      color: var(--mp-color-text-muted);
    }
    .charts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: var(--mp-space-5);
    }
  `,
})
export class SalesDashboard {
  protected readonly repository = lookupSignal(CustomerRepository);
  private readonly preferences = reportPreferences(inject(PreferencesService));
  protected readonly months = this.preferences.months;

  protected readonly orders = computed((): readonly Order[] => {
    const repository = this.repository();
    void repository?.load();
    const orders = repository?.orders() ?? [];
    return this.preferences.includeCancelled()
      ? orders
      : orders.filter((o) => o.status !== 'cancelled');
  });
  protected readonly revenue = computed(() => this.orders().reduce((s, o) => s + orderTotal(o), 0));
  protected readonly byMonth = computed(() => revenueByMonth(this.orders(), this.months()));
  protected readonly byStatus = computed(() =>
    (['open', 'shipped', 'paid', 'cancelled'] as const).map((status) => ({
      label: status,
      value: (this.repository()?.orders() ?? []).filter((o) => o.status === status).length,
    })),
  );
  protected readonly top = computed(() => {
    const totals = new Map<string, number>();
    for (const order of this.orders()) {
      totals.set(order.customerId, (totals.get(order.customerId) ?? 0) + orderTotal(order));
    }
    const customers = this.repository()?.customers() ?? [];
    return [...totals]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, value]) => ({ label: customers.find((c) => c.id === id)?.name ?? id, value }));
  });

  protected format(amount: number): string {
    return money(amount);
  }
}
