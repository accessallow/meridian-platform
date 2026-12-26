import { Component, inject, signal } from '@angular/core';
import { OptionsPanel } from '@meridian/options';
import { SimulationSettings } from './simulation-settings';

/** Options › Mission Control › Units and Time. */
@Component({
  selector: 'mc-units-options',
  template: `
    <fieldset>
      <legend>Temperature</legend>
      <label>
        <input
          type="radio"
          name="mc-temperature"
          [checked]="!fahrenheit()"
          (change)="fahrenheit.set(false)"
        />
        Degrees Celsius (°C)
      </label>
      <label>
        <input
          type="radio"
          name="mc-temperature"
          [checked]="fahrenheit()"
          (change)="fahrenheit.set(true)"
        />
        Degrees Fahrenheit (°F)
      </label>
    </fieldset>
    <fieldset>
      <legend>Mission clock</legend>
      <label>
        <input
          type="radio"
          name="mc-clock"
          [checked]="!dayOfYear()"
          (change)="dayOfYear.set(false)"
        />
        Date (2027-01-15)
      </label>
      <label>
        <input
          type="radio"
          name="mc-clock"
          [checked]="dayOfYear()"
          (change)="dayOfYear.set(true)"
        />
        Day of the year (2027-015)
      </label>
    </fieldset>
  `,
  styles: `
    :host,
    fieldset {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-2);
    }
    :host {
      gap: var(--mp-space-4);
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-block-end: var(--mp-space-2);
      font-weight: 600;
    }
  `,
})
export class UnitsOptions implements OptionsPanel {
  private readonly settings = inject(SimulationSettings);
  readonly fahrenheit = signal(false);
  readonly dayOfYear = signal(false);

  load(): void {
    this.fahrenheit.set(this.settings.fahrenheit());
    this.dayOfYear.set(this.settings.dayOfYear());
  }

  isChanged(): boolean {
    return (
      this.fahrenheit() !== this.settings.fahrenheit() ||
      this.dayOfYear() !== this.settings.dayOfYear()
    );
  }

  isValid(): boolean {
    return true;
  }

  apply(): void {
    this.settings.fahrenheit.set(this.fahrenheit());
    this.settings.dayOfYear.set(this.dayOfYear());
  }

  cancel(): void {
    this.load();
  }
}
