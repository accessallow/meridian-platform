import { Component, inject, signal } from '@angular/core';
import { PreferencesService } from '@meridian/core';
import { OptionsPanel } from '@meridian/options';
import { PERIOD_MONTHS, reportPreferences } from './preferences';

/** Options › Reports: the dashboard's period and whether cancelled orders count. */
@Component({
  selector: 'crm-reports-options',
  template: `
    <label for="crm-reports-months">Months on the revenue chart:</label>
    <select id="crm-reports-months" (change)="months.set(+$any($event.target).value)">
      @for (option of periods; track option) {
        <option [value]="option" [selected]="option === months()">{{ option }}</option>
      }
    </select>
    <label>
      <input
        type="checkbox"
        [checked]="includeCancelled()"
        (change)="includeCancelled.set($any($event.target).checked)"
      />
      Count cancelled orders
    </label>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-3);
      align-items: flex-start;
    }
    select {
      min-block-size: var(--mp-control-height);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
    }
  `,
})
export class ReportsOptions implements OptionsPanel {
  private readonly saved = reportPreferences(inject(PreferencesService));
  protected readonly periods = PERIOD_MONTHS;
  readonly months = signal(12);
  readonly includeCancelled = signal(false);

  load(): void {
    this.months.set(this.saved.months());
    this.includeCancelled.set(this.saved.includeCancelled());
  }

  isChanged(): boolean {
    return (
      this.months() !== this.saved.months() ||
      this.includeCancelled() !== this.saved.includeCancelled()
    );
  }

  isValid(): boolean {
    return PERIOD_MONTHS.includes(this.months());
  }

  apply(): void {
    this.saved.months.set(this.months());
    this.saved.includeCancelled.set(this.includeCancelled());
  }

  cancel(): void {
    this.load();
  }
}
