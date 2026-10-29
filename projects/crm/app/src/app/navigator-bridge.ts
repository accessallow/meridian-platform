import { Component, computed, input } from '@angular/core';
import { defineModule, lookupSignal } from '@meridian/core';
import { navigatorPanels } from '@meridian/explorer';
import { Customer, CustomerRepository, money } from '@crm/model';

/** The customer's order totals for the last twelve months, oldest first. */
export function monthlyTotals(
  orders: readonly { date: string; lines: readonly { quantity: number; unitPrice: number }[] }[],
  today = new Date(),
): { month: string; total: number }[] {
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - 11 + i, 1);
    return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  return months.map((month) => ({
    month,
    total: orders
      .filter((o) => o.date.startsWith(month))
      .reduce((sum, o) => sum + o.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0), 0),
  }));
}

/** A Navigator panel with the selected customer's sales over the last twelve months. */
@Component({
  selector: 'crm-sales-trend-panel',
  template: `
    @if (customer(); as c) {
      <figure>
        <figcaption>Sales of {{ c.name }}, last 12 months: {{ format(sum()) }}</figcaption>
        <svg viewBox="0 0 240 80" role="img" [attr.aria-label]="summary()">
          @for (bar of bars(); track bar.month; let i = $index) {
            <rect
              [attr.x]="i * 20 + 2"
              [attr.y]="78 - bar.height"
              width="16"
              [attr.height]="bar.height"
            />
          }
        </svg>
      </figure>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-3);
      font-size: var(--mp-font-size-small);
    }
    figure {
      margin: 0;
    }
    svg {
      inline-size: 100%;
      block-size: 80px;
    }
    rect {
      fill: var(--mp-color-accent);
    }
  `,
})
export class SalesTrendPanel {
  readonly context = input<readonly unknown[]>([]);
  private readonly repository = lookupSignal(CustomerRepository);
  protected readonly customer = computed(() => this.context()[0] as Customer | undefined);
  private readonly totals = computed(() => {
    const id = this.customer()?.id;
    return monthlyTotals((this.repository()?.orders() ?? []).filter((o) => o.customerId === id));
  });
  protected readonly sum = computed(() => this.totals().reduce((s, t) => s + t.total, 0));
  protected readonly bars = computed(() => {
    const max = Math.max(1, ...this.totals().map((t) => t.total));
    return this.totals().map((t) => ({ month: t.month, height: Math.round((t.total / max) * 74) }));
  });
  protected readonly summary = computed(() =>
    this.totals()
      .map((t) => `${t.month}: ${money(t.total)}`)
      .join(', '),
  );

  protected format(amount: number): string {
    return money(amount);
  }
}

/**
 * The eager `crm.reports.navigatorbridge` module: it activates only while both `crm.navigator`
 * and the `crm.reports` plugin are enabled, and adds the Sales Trend Navigator panel.
 */
export const navigatorBridgeModule = defineModule({
  id: 'crm.reports.navigatorbridge',
  displayName: 'CRM Reports Navigator Bridge',
  version: '0.1.0',
  activation: 'eager',
  dependencies: { 'crm.navigator': '^0.1.0', 'crm.reports': '^0.1.0' },
  layer: navigatorPanels({
    id: 'crm.salesTrend',
    contextType: Customer.name,
    displayName: 'Sales Trend',
    position: 200,
    component: () => SalesTrendPanel,
  }),
});
