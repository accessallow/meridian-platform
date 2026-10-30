import { Dialog } from '@angular/cdk/dialog';
import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { actionsModule, provideMeridianActions } from '@meridian/actions';
import { coreModule, defineModule, memoryStorage } from '@meridian/core';
import { BeanNode, Node, nodesModule, property, propertySet } from '@meridian/nodes';
import { dialogsModule } from '@meridian/dialogs';
import { createTestPlatform } from '@meridian/testing';
import { uiModule } from '@meridian/ui';
import { provideMeridianWindows, windowsModule } from '@meridian/windows';
import { explorerModule } from '../explorer-module';
import { PropertyEditorContext, propertyEditors } from './property-editor';
import { PropertySheet } from './property-sheet';

/** The element matching `selector`; fails the test if there is none. */
function el(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}`);
  return found;
}

interface Product {
  readonly name: string;
  readonly price: number;
  readonly available: boolean;
  readonly size: 's' | 'm' | 'l';
  readonly launched: Date | null;
  readonly color: string;
  readonly sku: string;
  readonly secret: string;
  readonly rating: number;
}

const product = (name: string, overrides: Partial<Product> = {}): Product => ({
  name,
  price: 10,
  available: true,
  size: 'm',
  launched: new Date(2024, 4, 1),
  color: '#336699',
  sku: `sku-${name}`,
  secret: 'x',
  rating: 3,
  ...overrides,
});

const productNode = (bean: Product) =>
  new BeanNode<Product>(bean, {
    nameKey: 'name',
    categories: [
      { id: 'general', displayName: 'General' },
      { id: 'sales', displayName: 'Sales' },
    ],
    properties: [
      { key: 'name', displayName: 'Name', category: 'general', description: 'The product name' },
      {
        key: 'price',
        displayName: 'Price',
        category: 'sales',
        attrs: { min: 0 },
        validate: (v) => {
          if (v < 0) throw new Error('Must not be negative.');
        },
      },
      { key: 'available', displayName: 'Available', category: 'sales' },
      {
        key: 'size',
        displayName: 'Size',
        category: 'general',
        options: [
          { value: 's', label: 'Small' },
          { value: 'm', label: 'Medium' },
          { value: 'l', label: 'Large' },
        ],
      },
      { key: 'launched', displayName: 'Launched', category: 'general', type: 'date' },
      { key: 'color', displayName: 'Colour', category: 'general', type: 'color' },
      { key: 'sku', displayName: 'SKU', category: 'general', readOnly: true },
      { key: 'secret', displayName: 'Secret', category: 'general', hidden: true },
      { key: 'rating', displayName: 'Rating', category: 'sales', type: 'rating' },
    ],
  });

@Component({
  selector: 'mp-test-rating',
  template: `<span class="stars">{{ context().value() }} stars</span>`,
})
class RatingEditor {
  readonly context = input.required<PropertyEditorContext<number>>();
}

@Component({
  selector: 'mp-test-dialog-editor',
  template: `<button class="set-dialog" (click)="context().commit('From dialog')">Set</button>`,
})
class DialogEditor {
  readonly context = input.required<PropertyEditorContext<string>>();
}

const ratingModule = defineModule({
  id: 'test.rating',
  displayName: 'Rating',
  version: '1.0.0',
  dependencies: { 'meridian.explorer': '^0.1.0' },
  layer: propertyEditors({ rating: () => RatingEditor }),
});

@Component({
  selector: 'mp-test-sheet',
  imports: [PropertySheet],
  template: `<mp-property-sheet label="Product" [nodes]="nodes()" />`,
})
class Host {
  readonly nodes = signal<readonly Node[]>([]);
}

async function setup(nodes: readonly Node[]) {
  await createTestPlatform({
    storage: memoryStorage(),
    modules: [
      coreModule,
      uiModule,
      actionsModule,
      nodesModule,
      windowsModule,
      dialogsModule,
      explorerModule,
      ratingModule,
    ],
    providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
  });
  const fixture = TestBed.createComponent(Host);
  const host = fixture.nativeElement as HTMLElement;
  document.body.appendChild(host);
  fixture.componentInstance.nodes.set(nodes);
  await settle(fixture);
  await settle(fixture);
  return { fixture, host };
}

async function settle(fixture: ComponentFixture<unknown>) {
  for (let i = 0; i < 3; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
  }
}

const rowOf = (host: HTMLElement, id: string) => {
  const row = host.querySelector<HTMLElement>(`[data-property="${id}"]`);
  if (!row) throw new Error(`No property ${id}`);
  return row;
};
const control = (host: HTMLElement, id: string) => el(rowOf(host, id), 'input') as HTMLInputElement;
const choice = (host: HTMLElement, id: string) =>
  el(rowOf(host, id), 'select') as HTMLSelectElement;
const change = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
  element.value = value;
  element.dispatchEvent(new Event('change'));
};

afterEach(() => {
  TestBed.inject(Dialog).closeAll();
  document.body.querySelectorAll('mp-test-sheet').forEach((el) => {
    el.remove();
  });
});

describe('PropertySheet', () => {
  it('says when nothing is selected or there are no properties', async () => {
    const { fixture, host } = await setup([]);
    expect(host.textContent).toContain('No selection.');
    fixture.componentInstance.nodes.set([new Node()]);
    await settle(fixture);
    expect(host.textContent).toContain('No properties.');
  });

  it('shows categories of labelled editors, without hidden properties', async () => {
    const { host } = await setup([productNode(product('Lamp'))]);
    const categories = [...host.querySelectorAll('.mp-category-toggle')].map((c) =>
      c.textContent.trim(),
    );
    expect(categories).toEqual(['General', 'Sales']);
    const ids = [...host.querySelectorAll('[data-property]')].map((r) =>
      r.getAttribute('data-property'),
    );
    expect(ids).toEqual([
      'name',
      'size',
      'launched',
      'color',
      'sku',
      'price',
      'available',
      'rating',
    ]);
    // The first test loads the editors' chunk, which can take a few more turns.
    const name = await vi.waitFor(() => control(host, 'name'));
    const label = el(rowOf(host, 'name'), 'label') as HTMLLabelElement;
    expect(label.htmlFor).toBe(name.id);
    expect(name.value).toBe('Lamp');
    expect(control(host, 'sku').readOnly).toBe(true);
    expect(rowOf(host, 'rating').querySelector('.stars')?.textContent).toBe('3 stars');
  });

  it('collapses categories and sorts alphabetically', async () => {
    const { fixture, host } = await setup([productNode(product('Lamp'))]);
    const toggle = el(host, '.mp-category-toggle') as HTMLButtonElement;
    toggle.click();
    await settle(fixture);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-property="name"]')).toBeNull();
    toggle.click();
    await settle(fixture);
    expect(host.querySelector('[data-property="name"]')).not.toBeNull();

    const [, alphabetical] = [
      ...host.querySelectorAll<HTMLButtonElement>('.mp-sheet-toolbar button'),
    ];
    alphabetical?.click();
    await settle(fixture);
    expect(host.querySelector('.mp-category-toggle')).toBeNull();
    const ids = [...host.querySelectorAll('[data-property]')].map((r) =>
      r.getAttribute('data-property'),
    );
    expect(ids).toEqual([
      'available',
      'color',
      'launched',
      'name',
      'price',
      'rating',
      'size',
      'sku',
    ]);
  });

  it('edits with the built-in editors', async () => {
    const node = productNode(product('Lamp'));
    const { fixture, host } = await setup([node]);
    change(control(host, 'name'), 'Desk lamp');
    change(control(host, 'price'), '25.5');
    const available = control(host, 'available');
    available.checked = false;
    available.dispatchEvent(new Event('change'));
    change(choice(host, 'size'), '2');
    change(control(host, 'launched'), '2025-03-04');
    change(control(host, 'color'), '#ff0000');
    await settle(fixture);
    expect(node.bean()).toMatchObject({
      name: 'Desk lamp',
      price: 25.5,
      available: false,
      size: 'l',
      launched: new Date(2025, 2, 4),
      color: '#ff0000',
    });
    expect(choice(host, 'size').value).toBe('2');
    expect(rowOf(host, 'color').textContent).toContain('#ff0000');
    change(control(host, 'launched'), '');
    await settle(fixture);
    expect(node.bean().launched).toBeNull();
  });

  it('reports invalid values and rejected changes in the description area', async () => {
    const node = productNode(product('Lamp'));
    const { fixture, host } = await setup([node]);
    const price = control(host, 'price');
    price.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    change(price, 'abc');
    await settle(fixture);
    expect(host.querySelector('.mp-description [role="alert"]')?.textContent).toBe(
      'Enter a number.',
    );
    expect(price.getAttribute('aria-invalid')).toBe('true');
    price.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle(fixture);
    expect(price.value).toBe('10');
    expect(host.querySelector('.mp-description [role="alert"]')).toBeNull();
    change(price, '-5');
    await settle(fixture);
    expect(host.querySelector('.mp-description [role="alert"]')?.textContent).toBe(
      'Could not set Price. Must not be negative.',
    );
    expect(node.bean().price).toBe(10);

    const name = await vi.waitFor(() => control(host, 'name'));
    name.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await settle(fixture);
    expect(host.querySelector('.mp-description')?.textContent).toContain('The product name');
    name.value = 'changed';
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(name.value).toBe('Lamp');
  });

  it('edits several nodes at once, showing values that differ', async () => {
    const a = productNode(product('A', { price: 10, available: true, size: 's' }));
    const b = productNode(product('B', { price: 20, available: true, size: 'm' }));
    const other = new Node({
      propertySets: [propertySet('x', 'X', [property({ id: 'price', value: () => 'text' })])],
    });
    const { fixture, host } = await setup([a, b]);
    const price = control(host, 'price');
    expect(price.value).toBe('');
    expect(price.placeholder).toBe('(different values)');
    expect(control(host, 'available').indeterminate).toBe(false);
    expect(choice(host, 'size').options[0]?.textContent).toBe('(different values)');
    change(price, '');
    change(price, '15');
    await settle(fixture);
    expect([a.bean().price, b.bean().price]).toEqual([15, 15]);
    expect(control(host, 'price').value).toBe('15');
    const name = await vi.waitFor(() => control(host, 'name'));
    change(name, '');
    expect(a.bean().name).toBe('A');

    fixture.componentInstance.nodes.set([a, other]);
    await settle(fixture);
    expect(host.textContent).toContain('No properties.');
  });

  it('shows indeterminate checkboxes and read-only text for mixed values', async () => {
    const a = productNode(product('A', { available: true, color: '#000000' }));
    const b = productNode(product('B', { available: false, color: '#ffffff' }));
    const { host } = await setup([a, b]);
    expect(control(host, 'available').indeterminate).toBe(true);
    expect(rowOf(host, 'color').textContent).toContain('(different values)');
  });

  it('opens a custom editor in a dialog', async () => {
    const value = signal('Initial');
    const node = new Node({
      propertySets: [
        propertySet('p', 'P', [
          property({
            id: 'notes',
            displayName: 'Notes',
            value,
            set: (v) => {
              value.set(v);
            },
            customEditor: () => Promise.resolve(DialogEditor),
          }),
          property({ id: 'fixed', displayName: 'Fixed', value: () => 7, type: 'unknown-type' }),
        ]),
      ],
    });
    const { fixture, host } = await setup([node]);
    const button = el(rowOf(host, 'notes'), '.mp-custom') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Edit Notes…');
    button.click();
    await settle(fixture);
    const dialog = el(document, 'mp-custom-editor-dialog');
    expect(dialog.querySelector('h2')?.textContent).toBe('Notes');
    (el(dialog, '.set-dialog') as HTMLButtonElement).click();
    await settle(fixture);
    expect(value()).toBe('From dialog');
    (el(dialog, '.mp-buttons button') as HTMLButtonElement).click();
    await settle(fixture);
    expect(document.querySelector('mp-custom-editor-dialog')).toBeNull();
    expect(control(host, 'fixed').value).toBe('7');
    expect(control(host, 'fixed').readOnly).toBe(true);
  });
});
