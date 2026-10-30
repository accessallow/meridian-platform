import { Component, input, signal, WritableSignal } from '@angular/core';
import { DefaultLookup } from '@meridian/core';
import { WizardDescriptor } from '@meridian/dialogs';
import { NotificationService } from '@meridian/notifications';
import {
  Customer,
  CustomerDraft,
  CustomerOpener,
  CustomerRepository,
  validateCustomer,
} from '@crm/model';

/** What the New Customer wizard collects. */
export interface NewCustomerDraft {
  readonly kind: 'business' | 'person';
  readonly company: string;
  readonly segment: 'enterprise' | 'smb';
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly city: string;
  readonly country: string;
  readonly creditLimit: string;
}

/** The customer a finished draft describes. */
export function draftToCustomer(draft: NewCustomerDraft, today = new Date()): CustomerDraft {
  const business = draft.kind === 'business';
  return {
    kind: draft.kind,
    name: business
      ? draft.company.trim()
      : `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim(),
    email: draft.email.trim(),
    phone: draft.phone.trim(),
    city: draft.city.trim(),
    country: draft.country.trim(),
    segment: business ? draft.segment : 'consumer',
    creditLimit: Number(draft.creditLimit || 0),
    active: true,
    since: today.toISOString().slice(0, 10),
    notes: '',
  };
}

const STYLES = `
  :host { display: grid; grid-template-columns: max-content minmax(0, 300px); align-items: center; gap: var(--mp-space-3) var(--mp-space-4); }
  fieldset { grid-column: 1 / -1; display: flex; flex-direction: column; gap: var(--mp-space-2); margin: 0; padding: 0; border: 0; }
  legend { margin-block-end: var(--mp-space-2); }
  input[type='text'], input[type='email'], input[type='number'], select {
    min-block-size: var(--mp-control-height); padding-inline: var(--mp-space-2); font: inherit; color: inherit;
    background: var(--mp-color-background); border: 1px solid var(--mp-color-control-border); border-radius: var(--mp-radius);
  }
`;

/** Updates one field of the draft from an input event. */
function edit(
  draft: WritableSignal<NewCustomerDraft>,
  key: keyof NewCustomerDraft,
  event: Event,
): void {
  const value = (event.target as HTMLInputElement).value;
  draft.update((d) => ({ ...d, [key]: value }));
}

/** Step 1: a business or a person. */
@Component({
  selector: 'crm-new-customer-type',
  template: `
    <fieldset>
      <legend>Is the customer a business or a person?</legend>
      <label>
        <input
          type="radio"
          name="crm-new-kind"
          value="business"
          [checked]="draft()().kind === 'business'"
          (change)="set('business')"
        />
        A business
      </label>
      <label>
        <input
          type="radio"
          name="crm-new-kind"
          value="person"
          [checked]="draft()().kind === 'person'"
          (change)="set('person')"
        />
        A person
      </label>
    </fieldset>
  `,
  styles: STYLES,
})
export class TypePanel {
  readonly draft = input.required<WritableSignal<NewCustomerDraft>>();

  protected set(kind: NewCustomerDraft['kind']): void {
    this.draft().update((d) => ({ ...d, kind }));
  }
}

/** Step 2 for a business. */
@Component({
  selector: 'crm-new-customer-business',
  template: `
    <label for="crm-new-company">Company name:</label>
    <input
      id="crm-new-company"
      type="text"
      [value]="draft()().company"
      (input)="set('company', $event)"
    />
    <label for="crm-new-segment">Segment:</label>
    <select id="crm-new-segment" (change)="set('segment', $event)">
      <option value="smb" [selected]="draft()().segment === 'smb'">Small business</option>
      <option value="enterprise" [selected]="draft()().segment === 'enterprise'">Enterprise</option>
    </select>
  `,
  styles: STYLES,
})
export class BusinessPanel {
  readonly draft = input.required<WritableSignal<NewCustomerDraft>>();

  protected set(key: keyof NewCustomerDraft, event: Event): void {
    edit(this.draft(), key, event);
  }
}

/** Step 2 for a person. */
@Component({
  selector: 'crm-new-customer-person',
  template: `
    <label for="crm-new-first">First name:</label>
    <input
      id="crm-new-first"
      type="text"
      [value]="draft()().firstName"
      (input)="set('firstName', $event)"
    />
    <label for="crm-new-last">Last name:</label>
    <input
      id="crm-new-last"
      type="text"
      [value]="draft()().lastName"
      (input)="set('lastName', $event)"
    />
  `,
  styles: STYLES,
})
export class PersonPanel {
  readonly draft = input.required<WritableSignal<NewCustomerDraft>>();

  protected set(key: keyof NewCustomerDraft, event: Event): void {
    edit(this.draft(), key, event);
  }
}

/** Step 3: contact and credit. */
@Component({
  selector: 'crm-new-customer-contact',
  template: `
    <label for="crm-new-email">E-mail:</label>
    <input
      id="crm-new-email"
      type="email"
      [value]="draft()().email"
      (input)="set('email', $event)"
    />
    <label for="crm-new-phone">Phone:</label>
    <input
      id="crm-new-phone"
      type="text"
      [value]="draft()().phone"
      (input)="set('phone', $event)"
    />
    <label for="crm-new-city">City:</label>
    <input id="crm-new-city" type="text" [value]="draft()().city" (input)="set('city', $event)" />
    <label for="crm-new-country">Country:</label>
    <input
      id="crm-new-country"
      type="text"
      [value]="draft()().country"
      (input)="set('country', $event)"
    />
    <label for="crm-new-credit">Credit limit:</label>
    <input
      id="crm-new-credit"
      type="number"
      min="0"
      step="500"
      [value]="draft()().creditLimit"
      (input)="set('creditLimit', $event)"
    />
  `,
  styles: STYLES,
})
export class ContactPanel {
  readonly draft = input.required<WritableSignal<NewCustomerDraft>>();

  protected set(key: keyof NewCustomerDraft, event: Event): void {
    edit(this.draft(), key, event);
  }
}

/**
 * The New Customer wizard: Type, then Business or Person (a branch), then Contact and Credit,
 * each validated. Finishing creates the customer in the repository and opens it.
 */
export function newCustomerWizard(
  lookup: DefaultLookup,
  notifications: NotificationService,
): WizardDescriptor<Customer> {
  const draft = signal<NewCustomerDraft>({
    kind: 'business',
    company: '',
    segment: 'smb',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    city: '',
    country: '',
    creditLimit: '0',
  });
  const inputs = { draft };
  const errors = () => validateCustomer(draftToCustomer(draft()));
  return new WizardDescriptor<Customer>({
    title: 'New Customer',
    panels: () => [
      { id: 'type', title: 'Customer Type', component: () => TypePanel, inputs },
      draft().kind === 'business'
        ? {
            id: 'business',
            title: 'Company',
            component: () => BusinessPanel,
            inputs,
            validate: () => (draft().company.trim() ? null : 'Enter the company name.'),
          }
        : {
            id: 'person',
            title: 'Person',
            component: () => PersonPanel,
            inputs,
            validate: () =>
              draft().firstName.trim() && draft().lastName.trim()
                ? null
                : 'Enter the first and last name.',
          },
      {
        id: 'contact',
        title: 'Contact and Credit',
        component: () => ContactPanel,
        inputs,
        validate: () => {
          const found = errors();
          if (!draft().email.trim()) return 'Enter an e-mail address.';
          return found['email'] ?? found['creditLimit'] ?? null;
        },
      },
    ],
    finish: async (progress) => {
      const repository = lookup.lookup(CustomerRepository);
      if (!repository) throw new Error('No customer repository is enabled.');
      progress.report('Creating the customer…', 0.5);
      const customer = await repository.createCustomer(draftToCustomer(draft()));
      notifications.notify({
        title: 'Customer created',
        detail: `${customer.name} (${customer.id}) was added.`,
        category: 'success',
      });
      await lookup.lookup(CustomerOpener)?.open(customer);
      return customer;
    },
  });
}
