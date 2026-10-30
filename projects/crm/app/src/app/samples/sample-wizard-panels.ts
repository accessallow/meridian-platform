import { Component, input, WritableSignal } from '@angular/core';
import { Account } from './sample-nodes';

/** What the Sample Account wizard collects. */
export interface AccountDraft {
  readonly kind: 'business' | 'person';
  readonly company: string;
  readonly industry: Account['industry'];
  readonly firstName: string;
  readonly lastName: string;
  readonly revenue: string;
  readonly active: boolean;
}

/** Sets one field of the draft from an input event. */
function update<K extends keyof AccountDraft>(
  draft: WritableSignal<AccountDraft>,
  key: K,
  value: AccountDraft[K],
): void {
  draft.update((d) => ({ ...d, [key]: value }));
}

const FORM_STYLES = `
  :host {
    display: grid;
    grid-template-columns: max-content minmax(0, 260px);
    align-items: center;
    gap: var(--mp-space-3) var(--mp-space-4);
  }
  fieldset {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: var(--mp-space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-block-end: var(--mp-space-2);
  }
  input[type='text'],
  input[type='number'],
  select {
    min-block-size: var(--mp-control-height);
    padding-inline: var(--mp-space-2);
    font: inherit;
    color: inherit;
    background: var(--mp-color-background);
    border: 1px solid var(--mp-color-control-border);
    border-radius: var(--mp-radius);
  }
`;

/** Step 1: business or person. */
@Component({
  selector: 'crm-account-kind-panel',
  template: `
    <fieldset>
      <legend>What kind of account is it?</legend>
      <label>
        <input
          type="radio"
          name="crm-account-kind"
          value="business"
          [checked]="draft()().kind === 'business'"
          (change)="set('business')"
        />
        A business
      </label>
      <label>
        <input
          type="radio"
          name="crm-account-kind"
          value="person"
          [checked]="draft()().kind === 'person'"
          (change)="set('person')"
        />
        An individual person
      </label>
    </fieldset>
  `,
  styles: FORM_STYLES,
})
export class AccountKindPanel {
  readonly draft = input.required<WritableSignal<AccountDraft>>();

  protected set(kind: AccountDraft['kind']): void {
    update(this.draft(), 'kind', kind);
  }
}

/** Step 2 for a business: the company. */
@Component({
  selector: 'crm-account-company-panel',
  template: `
    <label for="crm-account-company">Company name:</label>
    <input
      id="crm-account-company"
      type="text"
      [value]="draft()().company"
      (input)="text('company', $event)"
    />
    <label for="crm-account-industry">Industry:</label>
    <select id="crm-account-industry" (change)="industry($event)">
      @for (option of industries; track option.value) {
        <option [value]="option.value" [selected]="option.value === draft()().industry">
          {{ option.label }}
        </option>
      }
    </select>
  `,
  styles: FORM_STYLES,
})
export class AccountCompanyPanel {
  readonly draft = input.required<WritableSignal<AccountDraft>>();
  protected readonly industries = [
    { value: 'software', label: 'Software' },
    { value: 'retail', label: 'Retail' },
    { value: 'energy', label: 'Energy' },
  ] as const;

  protected text(key: 'company', event: Event): void {
    update(this.draft(), key, (event.target as HTMLInputElement).value);
  }

  protected industry(event: Event): void {
    update(
      this.draft(),
      'industry',
      (event.target as HTMLSelectElement).value as Account['industry'],
    );
  }
}

/** Step 2 for a person: the name. */
@Component({
  selector: 'crm-account-person-panel',
  template: `
    <label for="crm-account-first">First name:</label>
    <input
      id="crm-account-first"
      type="text"
      [value]="draft()().firstName"
      (input)="text('firstName', $event)"
    />
    <label for="crm-account-last">Last name:</label>
    <input
      id="crm-account-last"
      type="text"
      [value]="draft()().lastName"
      (input)="text('lastName', $event)"
    />
  `,
  styles: FORM_STYLES,
})
export class AccountPersonPanel {
  readonly draft = input.required<WritableSignal<AccountDraft>>();

  protected text(key: 'firstName' | 'lastName', event: Event): void {
    update(this.draft(), key, (event.target as HTMLInputElement).value);
  }
}

/** Step 3: revenue and status. */
@Component({
  selector: 'crm-account-sales-panel',
  template: `
    <label for="crm-account-revenue">Annual revenue (thousands):</label>
    <input
      id="crm-account-revenue"
      type="number"
      min="0"
      [value]="draft()().revenue"
      (input)="revenue($event)"
    />
    <span></span>
    <label>
      <input type="checkbox" [checked]="draft()().active" (change)="active($event)" />
      Active customer
    </label>
  `,
  styles: FORM_STYLES,
})
export class AccountSalesPanel {
  readonly draft = input.required<WritableSignal<AccountDraft>>();

  protected revenue(event: Event): void {
    update(this.draft(), 'revenue', (event.target as HTMLInputElement).value);
  }

  protected active(event: Event): void {
    update(this.draft(), 'active', (event.target as HTMLInputElement).checked);
  }
}
