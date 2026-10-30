import { TestBed } from '@angular/core/testing';
import { coreModule, defineModule, PreferencesService } from '@meridian/core';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import {
  Customer,
  CustomerOpener,
  CustomerRepository,
  modelModule,
  Order,
  SeedData,
  SignalRepository,
} from '@crm/model';
import { SalesDashboard } from './dashboard';
import { reportPreferences } from './preferences';

function day(monthsBack: number, days = 0): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - monthsBack, now.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function customer(id: string, name: string, country: string): Customer {
  return {
    id,
    kind: 'business',
    name,
    email: 'a@example.com',
    phone: '',
    city: '',
    country,
    segment: 'smb',
    creditLimit: 0,
    active: true,
    since: '2020-01-01',
    notes: '',
  };
}

function order(
  id: string,
  customerId: string,
  date: string,
  total: number,
  status: Order['status'],
): Order {
  return {
    id,
    customerId,
    date,
    status,
    lines: [{ productId: 'P-1', quantity: 1, unitPrice: total }],
  };
}

class TestRepository extends SignalRepository {
  readonly name = 'Test data';

  protected fetchAll(): Promise<SeedData> {
    return Promise.resolve({
      customers: [customer('A', 'Acme', 'Germany'), customer('B', 'Bolt', 'France')],
      orders: [
        order('O-1', 'A', day(0), 200, 'open'),
        order('O-2', 'B', day(0), 300, 'paid'),
        order('O-3', 'A', day(0), 1000, 'cancelled'),
        order('O-4', 'A', day(12), 250, 'paid'),
        order('O-5', 'B', day(0, 1), 5000, 'paid'),
      ],
      products: [],
    });
  }

  protected store(): Promise<void> {
    return Promise.resolve();
  }
}

async function boot() {
  const repository = new TestRepository();
  const opened: string[] = [];
  const opener: CustomerOpener = {
    open: (c) => {
      opened.push(c.id);
      return Promise.resolve();
    },
  };
  await createTestPlatform({
    modules: [
      coreModule,
      uiModule,
      modelModule,
      defineModule({
        id: 'test.data',
        displayName: 'Test data',
        version: '1.0.0',
        dependencies: { 'meridian.core': '^0.1.0', 'crm.model': '^0.1.0' },
        services: [
          { id: 'test.repository', token: CustomerRepository, useValue: repository },
          { id: 'test.opener', token: CustomerOpener, useValue: opener },
        ],
      }),
    ],
  });
  await repository.load();
  const fixture = TestBed.createComponent(SalesDashboard);
  fixture.detectChanges();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const render = () => {
    fixture.detectChanges();
    return root;
  };
  const prefs = reportPreferences(TestBed.inject(PreferencesService));
  return { fixture, root, render, opened, prefs };
}

function tiles(root: HTMLElement): string[] {
  return [...root.querySelectorAll('.tile')].map((tile) =>
    [...tile.children].map((part) => part.textContent.replace(/\s+/g, ' ').trim()).join(' '),
  );
}

function chart(root: HTMLElement, title: string): HTMLElement {
  const figure = [...root.querySelectorAll('figure')].find(
    (f) => f.querySelector('figcaption')?.textContent.trim() === title,
  );
  if (!figure) throw new Error(`no chart ${title}`);
  return figure;
}

function bar(root: HTMLElement, title: string, label: string): Element {
  const found = [...chart(root, title).querySelectorAll('g[role="button"]')].find((g) =>
    g.getAttribute('aria-label')?.startsWith(`${label} `),
  );
  if (!found) throw new Error(`no bar ${label}`);
  return found;
}

describe('SalesDashboard', () => {
  it('shows the key figures against the previous period, without cancelled or future orders', async () => {
    const { root, render, prefs } = await boot();
    expect(tiles(root)).toEqual([
      'Revenue €500 ▲ Up 100% on the previous 12 months',
      'Orders 2 ▲ Up 100% on the previous 12 months',
      'Average order €250 ● No change on the previous 12 months',
      'Open orders 1 None in the previous 12 months',
    ]);
    expect(root.querySelector('.source')?.textContent).toContain('Test data · until');

    prefs.includeCancelled.set(true);
    expect(tiles(render())[0]).toBe('Revenue €1,500 ▲ Up 500% on the previous 12 months');
  });

  it('switches the period from its picker, through the shared preference', async () => {
    const { root, render, prefs } = await boot();
    const select = root.querySelector('select');
    if (!select) throw new Error('no select');
    expect([...select.options].map((o) => o.textContent.trim())).toEqual([
      'Last 3 months',
      'Last 6 months',
      'Last 12 months',
      'Last 24 months',
      'Last 36 months',
    ]);
    select.value = '24';
    select.dispatchEvent(new Event('change'));
    expect(prefs.months()).toBe(24);
    expect(chart(render(), 'Revenue, last 24 months')).toBeTruthy();
    expect(tiles(root)[0]).toBe('Revenue €750 None in the previous 24 months');
  });

  it('lists the orders of a status, month or country, and opens customers', async () => {
    const { root, render, opened } = await boot();
    bar(root, 'Orders by status', 'Cancelled').dispatchEvent(new MouseEvent('click'));
    render();
    expect(root.querySelector('h2')?.textContent.trim()).toBe(
      'Cancelled orders, last 12 months: 1 order',
    );
    expect(
      [...root.querySelectorAll('.orders tbody tr')].map((r) => r.querySelector('td')?.textContent),
    ).toEqual(['O-3']);

    bar(root, 'Revenue by country', 'Germany').dispatchEvent(new MouseEvent('click'));
    render();
    expect(root.querySelector('h2')?.textContent.trim()).toBe(
      'Orders from Germany, last 12 months: 1 order',
    );
    root.querySelector<HTMLButtonElement>('.orders button.link')?.click();
    expect(opened).toEqual(['A']);

    const months = [...chart(root, 'Revenue, last 12 months').querySelectorAll('g[role="button"]')];
    months.at(-1)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    render();
    expect(root.querySelector('h2')?.textContent).toMatch(/^\s*Orders in \w{3} \d{4}: 2 orders/);

    bar(root, 'Top customers', 'Bolt').dispatchEvent(new MouseEvent('click'));
    expect(opened).toEqual(['A', 'B']);

    root.querySelector<HTMLButtonElement>('button[aria-label="Close the order list"]')?.click();
    expect(render().querySelector('.orders')).toBeNull();
  });
});
