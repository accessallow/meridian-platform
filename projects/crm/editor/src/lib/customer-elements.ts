import { Component, computed, inject } from '@angular/core';
import { MultiViewElementContext, TextEdit } from '@meridian/resources';
import { Customer, validateCustomer } from '@crm/model';
import { CustomerDataObject, customerText } from './customer-document';

interface Field {
  readonly key: keyof Customer;
  readonly label: string;
  readonly type: 'text' | 'number' | 'date' | 'checkbox' | 'select' | 'textarea';
  readonly options?: readonly { value: string; label: string }[];
}

const FIELDS: readonly Field[] = [
  { key: 'name', label: 'Name', type: 'text' },
  {
    key: 'kind',
    label: 'Kind',
    type: 'select',
    options: [
      { value: 'business', label: 'Business' },
      { value: 'person', label: 'Person' },
    ],
  },
  { key: 'email', label: 'E-mail', type: 'text' },
  { key: 'phone', label: 'Phone', type: 'text' },
  { key: 'city', label: 'City', type: 'text' },
  { key: 'country', label: 'Country', type: 'text' },
  {
    key: 'segment',
    label: 'Segment',
    type: 'select',
    options: [
      { value: 'enterprise', label: 'Enterprise' },
      { value: 'smb', label: 'Small business' },
      { value: 'consumer', label: 'Consumer' },
    ],
  },
  { key: 'creditLimit', label: 'Credit limit', type: 'number' },
  { key: 'since', label: 'Customer since', type: 'date' },
  { key: 'active', label: 'Active', type: 'checkbox' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

/**
 * The Form element of a customer document: one validated field per property. Edits change the
 * shared document text, so the JSON Source follows, and each is an undoable edit of this
 * element and a history entry.
 */
@Component({
  selector: 'crm-customer-form',
  template: `
    @if (customer(); as c) {
      <form class="form" (submit)="$event.preventDefault()">
        @for (field of fields; track field.key) {
          <label [for]="id + field.key" [class.check]="field.type === 'checkbox'">{{
            field.label
          }}</label>
          @switch (field.type) {
            @case ('select') {
              <select [id]="id + field.key" (change)="set(field, $event)">
                @for (option of field.options ?? []; track option.value) {
                  <option [value]="option.value" [selected]="c[field.key] === option.value">
                    {{ option.label }}
                  </option>
                }
              </select>
            }
            @case ('checkbox') {
              <input
                type="checkbox"
                [id]="id + field.key"
                [checked]="c[field.key] === true"
                (change)="set(field, $event)"
              />
            }
            @case ('textarea') {
              <textarea
                [id]="id + field.key"
                [value]="c[field.key]"
                (input)="set(field, $event)"
              ></textarea>
            }
            @default {
              <input
                [type]="field.type"
                [id]="id + field.key"
                [value]="c[field.key]"
                [attr.aria-invalid]="errors()[field.key] ? true : null"
                [attr.aria-describedby]="errors()[field.key] ? id + field.key + '-error' : null"
                (input)="set(field, $event)"
              />
            }
          }
          <span class="error" [id]="id + field.key + '-error'" role="alert">{{
            errors()[field.key] ?? ''
          }}</span>
        }
      </form>
    } @else {
      <p class="problem" role="alert">
        The document is not a valid customer. Fix it in the JSON Source.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-4);
    }
    .form {
      display: grid;
      grid-template-columns: max-content minmax(0, 360px) 1fr;
      align-items: center;
      gap: var(--mp-space-3) var(--mp-space-4);
    }
    input:not([type='checkbox']),
    select,
    textarea {
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    input[aria-invalid='true'] {
      border-color: var(--mp-color-danger);
    }
    input[type='checkbox'] {
      justify-self: start;
    }
    textarea {
      min-block-size: 4em;
    }
    .error,
    .problem {
      color: var(--mp-color-danger);
    }
  `,
})
export class CustomerForm {
  private readonly context = inject(MultiViewElementContext);
  private readonly data = this.context.dataObject as CustomerDataObject;
  private static nextId = 0;
  protected readonly id = `crm-form-${String(++CustomerForm.nextId)}-`;
  protected readonly fields = FIELDS;
  protected readonly customer = computed(() => this.data.customer());
  protected readonly errors = computed(() => {
    const customer = this.customer();
    return customer ? validateCustomer(customer) : {};
  });

  protected set(field: Field, event: Event): void {
    const customer = this.customer();
    if (!customer) return;
    const target = event.target as HTMLInputElement;
    const value =
      field.type === 'checkbox'
        ? target.checked
        : field.type === 'number'
          ? Number(target.value)
          : target.value;
    if (customer[field.key] === value) return;
    const before = this.data.text() ?? '';
    const after = customerText({ ...customer, [field.key]: value });
    this.data.setText(after);
    this.context.undoRedo.addEdit(
      new TextEdit(this.data, `Change ${field.label}`, before, after, field.type === 'text'),
    );
    this.data.record(`${field.label}: ${String(customer[field.key])} → ${String(value)}`);
  }
}

/** The History element: every edit and save of the document, newest first. */
@Component({
  selector: 'crm-customer-history',
  template: `
    <ol class="history" reversed aria-label="History">
      @for (entry of entries(); track $index) {
        <li>
          <time [attr.datetime]="iso(entry.time)">{{ time(entry.time) }}</time>
          {{ entry.text }}
        </li>
      } @empty {
        <li class="empty">No changes yet.</li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--mp-space-4);
    }
    .history {
      margin: 0;
    }
    time,
    .empty {
      color: var(--mp-color-text-muted);
      margin-inline-end: var(--mp-space-3);
    }
  `,
})
export class CustomerHistory {
  private readonly data = inject(MultiViewElementContext).dataObject as CustomerDataObject;
  protected readonly entries = computed(() => [...this.data.history()].reverse());

  protected time(time: number): string {
    return new Date(time).toLocaleTimeString();
  }

  protected iso(time: number): string {
    return new Date(time).toISOString();
  }
}
