import { Component, computed, inject, input } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { formatValue, isoDate } from '@meridian/nodes';
import { PropertyEditorContext } from './property-editor';

/** Styles shared by the built-in editors: compact controls that fill the value cell. */
const EDITOR_STYLES = `
  :host {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--mp-space-1);
    min-inline-size: 0;
  }
  .mp-editor {
    flex: 1 1 auto;
    box-sizing: border-box;
    min-inline-size: 0;
    min-block-size: calc(var(--mp-control-height) - 4px);
    padding-inline: var(--mp-space-1);
    font: inherit;
    color: var(--mp-color-text);
    background: var(--mp-color-background);
    border: 1px solid transparent;
    border-radius: var(--mp-radius);
  }
  .mp-editor:hover:not(:disabled, [readonly]) {
    border-color: var(--mp-color-control-border);
  }
  .mp-editor:focus-visible {
    border-color: var(--mp-color-focus);
    outline: 1px solid var(--mp-color-focus);
  }
  .mp-editor[readonly],
  .mp-editor:disabled {
    color: var(--mp-color-text-muted);
    background: transparent;
  }
  .mp-editor[aria-invalid='true'] {
    border-color: var(--mp-color-danger);
  }
  .mp-editor[type='checkbox'] {
    flex: none;
    min-block-size: auto;
  }
  .mp-editor[type='color'] {
    flex: none;
    inline-size: 3em;
    padding: 0;
  }
`;

/** A text field. Enter or leaving the field commits; Escape reverts. */
@Component({
  selector: 'mp-string-editor',
  template: `
    <input
      class="mp-editor"
      type="text"
      [id]="context().inputId"
      [value]="text()"
      [placeholder]="context().mixed() ? mixed() : ''"
      [readOnly]="context().readOnly()"
      [attr.aria-describedby]="context().descriptionId"
      [attr.aria-invalid]="context().error() ? 'true' : null"
      [attr.maxlength]="context().property.attrs['maxLength'] ?? null"
      (change)="commit($event)"
      (keydown.escape)="revert($event)"
    />
  `,
  styles: EDITOR_STYLES,
})
export class StringEditor {
  readonly context = input.required<PropertyEditorContext>();
  protected readonly mixed = inject(I18nService).text(msg('meridian.explorer.mixed'));
  protected readonly text = computed(() => {
    const value = this.context().value();
    return value === undefined ? '' : formatValue(value);
  });

  protected commit(event: Event): void {
    const field = event.target as HTMLInputElement;
    if (this.context().mixed() && field.value === '') return;
    void this.context().commit(field.value);
  }

  protected revert(event: Event): void {
    const field = event.target as HTMLInputElement;
    field.value = this.text();
    this.context().invalid(null);
  }
}

/** A number field, with the property's `min`, `max` and `step` attributes. */
@Component({
  selector: 'mp-number-editor',
  template: `
    <input
      class="mp-editor"
      type="number"
      [id]="context().inputId"
      [value]="text()"
      [placeholder]="context().mixed() ? mixed() : ''"
      [readOnly]="context().readOnly()"
      [attr.min]="context().property.attrs['min'] ?? null"
      [attr.max]="context().property.attrs['max'] ?? null"
      [attr.step]="context().property.attrs['step'] ?? 'any'"
      [attr.aria-describedby]="context().descriptionId"
      [attr.aria-invalid]="context().error() ? 'true' : null"
      (change)="commit($event)"
      (keydown.escape)="revert($event)"
    />
  `,
  styles: EDITOR_STYLES,
})
export class NumberEditor {
  readonly context = input.required<PropertyEditorContext<number>>();
  private readonly i18n = inject(I18nService);
  protected readonly mixed = this.i18n.text(msg('meridian.explorer.mixed'));
  protected readonly text = computed(() => {
    const value = this.context().value();
    return value === undefined ? '' : String(value);
  });

  protected commit(event: Event): void {
    const field = event.target as HTMLInputElement;
    if (this.context().mixed() && field.value === '') return;
    const value = field.value.trim() === '' ? Number.NaN : Number(field.value);
    if (Number.isNaN(value)) {
      this.context().invalid(this.i18n.format(msg('meridian.explorer.invalidNumber')));
      return;
    }
    void this.context().commit(value);
  }

  protected revert(event: Event): void {
    (event.target as HTMLInputElement).value = this.text();
    this.context().invalid(null);
  }
}

/** A checkbox; mixed values show as indeterminate. */
@Component({
  selector: 'mp-boolean-editor',
  template: `
    <input
      class="mp-editor"
      type="checkbox"
      [id]="context().inputId"
      [checked]="context().value() === true"
      [indeterminate]="context().mixed()"
      [disabled]="context().readOnly()"
      [attr.aria-describedby]="context().descriptionId"
      (change)="commit($event)"
    />
  `,
  styles: EDITOR_STYLES,
})
export class BooleanEditor {
  readonly context = input.required<PropertyEditorContext<boolean>>();

  protected commit(event: Event): void {
    void this.context().commit((event.target as HTMLInputElement).checked);
  }
}

/** A drop-down of the property's options. */
@Component({
  selector: 'mp-enum-editor',
  template: `
    <select
      class="mp-editor"
      [id]="context().inputId"
      [disabled]="context().readOnly()"
      [attr.aria-describedby]="context().descriptionId"
      (change)="commit($event)"
    >
      @if (selected() < 0) {
        <option value="" selected>{{ context().mixed() ? mixed() : '' }}</option>
      }
      @for (option of labels(); track $index) {
        <option [value]="$index" [selected]="$index === selected()">{{ option }}</option>
      }
    </select>
  `,
  styles: EDITOR_STYLES,
})
export class EnumEditor {
  readonly context = input.required<PropertyEditorContext>();
  private readonly i18n = inject(I18nService);
  protected readonly mixed = this.i18n.text(msg('meridian.explorer.mixed'));
  protected readonly labels = computed(() =>
    this.context().property.options.map((o) => this.i18n.format(o.label)),
  );
  protected readonly selected = computed(() => {
    const context = this.context();
    if (context.mixed()) return -1;
    const value = context.value();
    return context.property.options.findIndex((o) => o.value === value);
  });

  protected commit(event: Event): void {
    const index = Number((event.target as HTMLSelectElement).value);
    const option = this.context().property.options[index];
    if (option) void this.context().commit(option.value);
  }
}

/** A date field. Its value is a `Date` (local midnight) or `null`. */
@Component({
  selector: 'mp-date-editor',
  template: `
    <input
      class="mp-editor"
      type="date"
      [id]="context().inputId"
      [value]="text()"
      [readOnly]="context().readOnly()"
      [attr.min]="context().property.attrs['min'] ?? null"
      [attr.max]="context().property.attrs['max'] ?? null"
      [attr.aria-describedby]="context().descriptionId"
      (change)="commit($event)"
    />
  `,
  styles: EDITOR_STYLES,
})
export class DateEditor {
  readonly context = input.required<PropertyEditorContext<Date | null>>();
  protected readonly text = computed(() => {
    const value = this.context().value();
    return value instanceof Date && !Number.isNaN(value.getTime()) ? isoDate(value) : '';
  });

  protected commit(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
    void this.context().commit(date);
  }
}

/** A colour picker with the colour's hex code. Values are `#rrggbb` strings. */
@Component({
  selector: 'mp-color-editor',
  template: `
    <input
      class="mp-editor"
      type="color"
      [id]="context().inputId"
      [value]="color()"
      [disabled]="context().readOnly()"
      [attr.aria-describedby]="context().descriptionId"
      (change)="commit($event)"
    />
    <span class="mp-color-code">{{ context().mixed() ? mixed() : context().value() }}</span>
  `,
  styles: [EDITOR_STYLES, '.mp-color-code { font-family: var(--mp-font-family-mono); }'],
})
export class ColorEditor {
  readonly context = input.required<PropertyEditorContext<string>>();
  protected readonly mixed = inject(I18nService).text(msg('meridian.explorer.mixed'));
  protected readonly color = computed(() => {
    const value = this.context().value();
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  });

  protected commit(event: Event): void {
    void this.context().commit((event.target as HTMLInputElement).value);
  }
}
