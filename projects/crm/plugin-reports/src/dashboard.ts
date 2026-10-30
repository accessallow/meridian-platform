import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { lookupSignal, PreferencesService } from '@meridian/core';
import { IconButton } from '@meridian/ui';
import { Customer, CustomerOpener, CustomerRepository, money, Order, orderTotal } from '@crm/model';
import { BarChart } from './charts';
import { PERIOD_MONTHS, reportPreferences } from './preferences';
import {
  Bar,
  change,
  inPeriod,
  ordersByStatus,
  period,
  revenueByCountry,
  revenueByMonth,
  salesFigures,
  statusName,
  topCustomers,
} from './sales';

/** At most this many orders show in the order list. */
const MAX_ROWS = 100;

/** The orders the list below the charts shows: one month, status or country. */
interface Drill {
  readonly title: string;
  readonly test: (order: Order, customer: Customer | undefined) => boolean;
  /** Whether cancelled orders show even when they do not count. */
  readonly allStatuses: boolean;
}

/**
 * The Sales Dashboard: key figures compared with the previous period, revenue per month, orders
 * per status, the top customers and revenue per country, as SVG charts over the repository's
 * data. It follows the repository live. Clicking a month, status or country lists its orders;
 * clicking a customer opens it.
 */
@Component({
  selector: 'crm-sales-dashboard',
  imports: [BarChart, IconButton],
  template: `
    <div class="bar">
      <h1>Sales Dashboard</h1>
      <label for="crm-dashboard-period">Period:</label>
      <select id="crm-dashboard-period" (change)="setMonths($event)">
        @for (option of periods; track option) {
          <option [value]="option" [selected]="option === months()">
            Last {{ option }} months
          </option>
        }
      </select>
      @if (repository(); as repo) {
        <span class="source">{{ repo.name }} · until {{ current().until }}</span>
      }
    </div>
    @if (repository()) {
      <ul class="tiles" aria-label="Key figures">
        @for (tile of tiles(); track tile.name) {
          <li class="tile">
            <span class="name">{{ tile.name }}</span>
            <span class="figure">{{ tile.value }}</span>
            <span class="change">
              @if (tile.change === null) {
                None in the previous {{ months() }} months
              } @else {
                <span aria-hidden="true">{{
                  tile.change > 0 ? '▲' : tile.change < 0 ? '▼' : '●'
                }}</span>
                {{ tile.change > 0 ? 'Up' : tile.change < 0 ? 'Down' : 'No change' }}
                @if (tile.change !== 0) {
                  {{ percent(tile.change) }}
                }
                on the previous {{ months() }} months
              }
            </span>
          </li>
        }
      </ul>
      <div class="charts">
        <crm-bar-chart
          [title]="'Revenue, last ' + months() + ' months'"
          [bars]="byMonth()"
          [interactive]="true"
          (selected)="showMonth($event)"
        />
        <crm-bar-chart
          title="Orders by status"
          [bars]="byStatus()"
          [horizontal]="true"
          [currency]="false"
          [interactive]="true"
          (selected)="showStatus($event)"
        />
        <crm-bar-chart
          title="Top customers"
          [bars]="top()"
          [horizontal]="true"
          [interactive]="!!opener()"
          (selected)="openCustomer($event.key)"
        />
        <crm-bar-chart
          title="Revenue by country"
          [bars]="byCountry()"
          [horizontal]="true"
          [interactive]="true"
          (selected)="showCountry($event)"
        />
      </div>
      @if (drill(); as d) {
        <section class="orders" aria-labelledby="crm-dashboard-orders">
          <div class="bar">
            <h2 id="crm-dashboard-orders" tabindex="-1" #ordersHeading>
              {{ d.title }}: {{ rows().length }} {{ rows().length === 1 ? 'order' : 'orders' }}
            </h2>
            <button
              mpIconButton
              type="button"
              icon="close"
              label="Close the order list"
              (click)="drill.set(null)"
            ></button>
          </div>
          @if (rows().length) {
            <table aria-labelledby="crm-dashboard-orders">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Date</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Status</th>
                  <th scope="col" class="number">Total</th>
                </tr>
              </thead>
              <tbody>
                @for (row of shownRows(); track row.order.id) {
                  <tr>
                    <td>{{ row.order.id }}</td>
                    <td>{{ row.order.date }}</td>
                    <td>
                      @if (opener() && row.customer) {
                        <button type="button" class="link" (click)="openCustomer(row.customer.id)">
                          {{ row.customer.name }}
                        </button>
                      } @else {
                        {{ row.customer?.name ?? row.order.customerId }}
                      }
                    </td>
                    <td>{{ status(row.order.status) }}</td>
                    <td class="number">{{ format(total(row.order)) }}</td>
                  </tr>
                }
              </tbody>
            </table>
            @if (rows().length > shownRows().length) {
              <p class="more">
                Showing the latest {{ shownRows().length }} of {{ rows().length }} orders.
              </p>
            }
          } @else {
            <p class="more">No orders.</p>
          }
        </section>
      }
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
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--mp-space-3);
    }
    h1 {
      margin: 0 var(--mp-space-4) 0 0;
      font-size: 1.3em;
    }
    h2 {
      margin: 0;
      font-size: 1.1em;
    }
    select {
      min-block-size: var(--mp-control-height);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
    }
    .source,
    .change,
    .name,
    .more {
      color: var(--mp-color-text-muted);
    }
    .source {
      margin-inline-start: auto;
    }
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: var(--mp-space-3);
      margin: var(--mp-space-4) 0;
      padding: 0;
      list-style: none;
    }
    .tile {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-1);
      padding: var(--mp-space-3) var(--mp-space-4);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
    }
    .figure {
      font-size: 1.6em;
      font-weight: 600;
    }
    .change {
      font-size: var(--mp-font-size-small);
    }
    .charts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: var(--mp-space-5);
    }
    .orders {
      margin-block-start: var(--mp-space-5);
    }
    table {
      inline-size: 100%;
      margin-block-start: var(--mp-space-3);
      border-collapse: collapse;
    }
    th,
    td {
      padding: var(--mp-space-1) var(--mp-space-3);
      text-align: start;
      border-block-end: 1px solid var(--mp-color-border);
    }
    .number {
      text-align: end;
    }
    .link {
      padding: 0;
      font: inherit;
      color: var(--mp-color-accent);
      text-decoration: underline;
      cursor: pointer;
      background: none;
      border: 0;
    }
  `,
})
export class SalesDashboard {
  protected readonly repository = lookupSignal(CustomerRepository);
  protected readonly opener = lookupSignal(CustomerOpener);
  private readonly preferences = reportPreferences(inject(PreferencesService));
  private readonly injector = inject(Injector);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('ordersHeading');
  private readonly today = new Date();
  protected readonly periods = PERIOD_MONTHS;
  protected readonly months = this.preferences.months;
  /** The order list below the charts, if one is open. */
  protected readonly drill = signal<Drill | null>(null);

  protected readonly current = computed(() => period(this.months(), this.today));
  private readonly previous = computed(() => period(this.months(), this.today, 1));
  private readonly customers = computed(() => this.repository()?.customers() ?? []);
  private readonly customerById = computed(() => new Map(this.customers().map((c) => [c.id, c])));
  /** Every order of the period, cancelled ones too. */
  private readonly periodOrders = computed(() =>
    (this.repository()?.orders() ?? []).filter((o) => inPeriod(o, this.current())),
  );
  /** The orders of the period that count towards revenue. */
  private readonly counted = computed(() => this.counting(this.periodOrders()));

  protected readonly tiles = computed(() => {
    const now = salesFigures(this.counted());
    const before = salesFigures(
      this.counting(
        (this.repository()?.orders() ?? []).filter((o) => inPeriod(o, this.previous())),
      ),
    );
    return [
      { name: 'Revenue', value: money(now.revenue), change: change(now.revenue, before.revenue) },
      {
        name: 'Orders',
        value: now.orders.toLocaleString('en'),
        change: change(now.orders, before.orders),
      },
      {
        name: 'Average order',
        value: money(now.average),
        change: change(now.average, before.average),
      },
      {
        name: 'Open orders',
        value: now.open.toLocaleString('en'),
        change: change(now.open, before.open),
      },
    ];
  });
  protected readonly byMonth = computed(() => revenueByMonth(this.counted(), this.current()));
  protected readonly byStatus = computed(() => ordersByStatus(this.periodOrders()));
  protected readonly top = computed(() => topCustomers(this.counted(), this.customers()));
  protected readonly byCountry = computed(() => revenueByCountry(this.counted(), this.customers()));

  protected readonly rows = computed(() => {
    const drill = this.drill();
    if (!drill) return [];
    const byId = this.customerById();
    return (drill.allStatuses ? this.periodOrders() : this.counted())
      .map((order) => ({ order, customer: byId.get(order.customerId) }))
      .filter(({ order, customer }) => drill.test(order, customer))
      .sort(
        (a, b) => b.order.date.localeCompare(a.order.date) || b.order.id.localeCompare(a.order.id),
      );
  });
  protected readonly shownRows = computed(() => this.rows().slice(0, MAX_ROWS));

  constructor() {
    effect(() => void this.repository()?.load());
  }

  protected setMonths(event: Event): void {
    const months = Number((event.target as HTMLSelectElement).value);
    if (PERIOD_MONTHS.includes(months)) this.months.set(months);
  }

  protected showMonth(bar: Bar): void {
    this.show({
      title: `Orders in ${bar.label}`,
      test: (o) => o.date.startsWith(bar.key ?? ''),
      allStatuses: false,
    });
  }

  protected showStatus(bar: Bar): void {
    this.show({
      title: `${bar.label} orders, last ${String(this.months())} months`,
      test: (o) => o.status === bar.key,
      allStatuses: true,
    });
  }

  protected showCountry(bar: Bar): void {
    this.show({
      title: `Orders from ${bar.label}, last ${String(this.months())} months`,
      test: (_, customer) => (customer?.country ?? 'Unknown') === bar.key,
      allStatuses: false,
    });
  }

  protected openCustomer(id: string | undefined): void {
    const customer = id === undefined ? undefined : this.customerById().get(id);
    if (customer) void this.opener()?.open(customer);
  }

  protected percent(fraction: number): string {
    return Math.abs(fraction).toLocaleString('en', { style: 'percent', maximumFractionDigits: 1 });
  }

  protected status(status: string): string {
    return statusName(status);
  }

  protected total(order: Order): number {
    return orderTotal(order);
  }

  protected format(amount: number): string {
    return money(amount);
  }

  private counting(orders: readonly Order[]): readonly Order[] {
    return this.preferences.includeCancelled()
      ? orders
      : orders.filter((o) => o.status !== 'cancelled');
  }

  /** Opens the order list and moves focus to it, so keyboard users land on the result. */
  private show(drill: Drill): void {
    this.drill.set(drill);
    afterNextRender(() => this.heading()?.nativeElement.focus(), { injector: this.injector });
  }
}
