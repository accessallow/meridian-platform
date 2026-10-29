import { Component, computed, inject, signal } from '@angular/core';
import { I18nService, PreferencesService } from '@meridian/core';
import { OptionsPanel } from '../options-registry';
import { PANEL_STYLES } from './panel-styles';

/** The preference the explorer reads to decide whether Delete asks first. */
export const CONFIRM_DELETE_PREFERENCE = { module: 'meridian.explorer', key: 'confirmDelete' };

/** Options › General: the language and whether Delete asks for confirmation. */
@Component({
  selector: 'mp-general-options',
  template: `
    <div class="row">
      <label for="mp-general-language">Language:</label>
      <select id="mp-general-language" (change)="setLocale($event)">
        @for (option of locales(); track option.id) {
          <option [value]="option.id" [selected]="option.id === locale()">{{ option.name }}</option>
        }
      </select>
    </div>
    <label>
      <input type="checkbox" [checked]="confirmDelete()" (change)="setConfirmDelete($event)" />
      Ask before deleting
    </label>
  `,
  styles: PANEL_STYLES,
})
export class GeneralOptions implements OptionsPanel {
  private readonly i18n = inject(I18nService);
  private readonly confirmPreference = inject(PreferencesService)
    .forModule(CONFIRM_DELETE_PREFERENCE.module)
    .get(CONFIRM_DELETE_PREFERENCE.key, true);

  readonly locale = signal('en');
  readonly confirmDelete = signal(true);

  protected readonly locales = computed(() => {
    const names = new Intl.DisplayNames([this.i18n.locale()], { type: 'language' });
    const ids = new Set([...this.i18n.availableLocales(), this.i18n.locale()]);
    return [...ids].map((id) => ({ id, name: names.of(id) ?? id }));
  });

  load(): void {
    this.locale.set(this.i18n.locale());
    this.confirmDelete.set(this.confirmPreference());
  }

  isChanged(): boolean {
    return (
      this.locale() !== this.i18n.locale() || this.confirmDelete() !== this.confirmPreference()
    );
  }

  isValid(): boolean {
    return true;
  }

  async apply(): Promise<void> {
    this.confirmPreference.set(this.confirmDelete());
    if (this.locale() !== this.i18n.locale()) await this.i18n.setLocale(this.locale());
  }

  cancel(): void {
    this.load();
  }

  protected setLocale(event: Event): void {
    this.locale.set((event.target as HTMLSelectElement).value);
  }

  protected setConfirmDelete(event: Event): void {
    this.confirmDelete.set((event.target as HTMLInputElement).checked);
  }
}
