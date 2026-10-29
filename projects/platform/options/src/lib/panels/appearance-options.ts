import { Component, computed, inject, signal } from '@angular/core';
import { Density, FONT_SIZE_RANGE, ThemeMode, ThemeService } from '@meridian/ui';
import { OptionsPanel } from '../options-registry';
import { PANEL_STYLES } from './panel-styles';

/** Options › Appearance: theme, density, font size and high contrast. */
@Component({
  selector: 'mp-appearance-options',
  template: `
    <fieldset>
      <legend>Theme</legend>
      @for (option of themes; track option.value) {
        <label>
          <input
            type="radio"
            name="mp-theme"
            [value]="option.value"
            [checked]="theme() === option.value"
            (change)="theme.set(option.value)"
          />
          {{ option.label }}
        </label>
      }
    </fieldset>
    <fieldset>
      <legend>Density</legend>
      @for (option of densities; track option.value) {
        <label>
          <input
            type="radio"
            name="mp-density"
            [value]="option.value"
            [checked]="density() === option.value"
            (change)="density.set(option.value)"
          />
          {{ option.label }}
        </label>
      }
    </fieldset>
    <div class="row">
      <label for="mp-font-size">Font size (pixels):</label>
      <input
        id="mp-font-size"
        type="number"
        [min]="range.min"
        [max]="range.max"
        [value]="fontSize()"
        [attr.aria-invalid]="!isValid()"
        aria-describedby="mp-font-size-hint"
        (input)="setFontSize($event)"
      />
      <span id="mp-font-size-hint" class="hint" [class.error]="!isValid()">
        {{ range.min }}–{{ range.max }}
      </span>
    </div>
    <label>
      <input type="checkbox" [checked]="contrast()" (change)="setContrast($event)" />
      High contrast
    </label>
  `,
  styles: PANEL_STYLES,
})
export class AppearanceOptions implements OptionsPanel {
  private readonly service = inject(ThemeService);
  protected readonly range = FONT_SIZE_RANGE;
  protected readonly themes: readonly { value: ThemeMode; label: string }[] = [
    { value: 'system', label: 'Follow the system' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  protected readonly densities: readonly { value: Density; label: string }[] = [
    { value: 'compact', label: 'Compact' },
    { value: 'comfortable', label: 'Comfortable' },
  ];

  readonly theme = signal<ThemeMode>('system');
  readonly density = signal<Density>('compact');
  readonly fontSize = signal('13');
  readonly contrast = signal(false);

  private readonly size = computed(() => Number(this.fontSize()));

  load(): void {
    this.theme.set(this.service.theme());
    this.density.set(this.service.density());
    this.fontSize.set(String(this.service.fontSize()));
    this.contrast.set(this.service.highContrast());
  }

  isChanged(): boolean {
    return (
      this.theme() !== this.service.theme() ||
      this.density() !== this.service.density() ||
      this.size() !== this.service.fontSize() ||
      this.contrast() !== this.service.highContrast()
    );
  }

  isValid(): boolean {
    const size = this.size();
    return Number.isInteger(size) && size >= this.range.min && size <= this.range.max;
  }

  apply(): void {
    this.service.setTheme(this.theme());
    this.service.setDensity(this.density());
    this.service.setFontSize(this.size());
    this.service.setHighContrast(this.contrast());
  }

  cancel(): void {
    this.load();
  }

  protected setFontSize(event: Event): void {
    this.fontSize.set((event.target as HTMLInputElement).value);
  }

  protected setContrast(event: Event): void {
    this.contrast.set((event.target as HTMLInputElement).checked);
  }
}
