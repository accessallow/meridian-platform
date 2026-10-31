import { Component, inject, signal } from '@angular/core';
import { PreferencesService } from '@meridian/core';
import { OptionsPanel } from '@meridian/options';

/** Tools › Options › Help Desk. */
@Component({
  selector: 'desk-options',
  template: `
    <label>
      <input
        type="checkbox"
        [checked]="confirmSolve()"
        (change)="confirmSolve.set($any($event.target).checked)"
      />
      Ask before solving tickets
    </label>
  `,
})
export class DeskOptions implements OptionsPanel {
  private readonly saved = inject(PreferencesService)
    .forModule('desk.ui')
    .get('confirmSolve', true);
  readonly confirmSolve = signal(true);

  load(): void {
    this.confirmSolve.set(this.saved());
  }

  isChanged(): boolean {
    return this.confirmSolve() !== this.saved();
  }

  isValid(): boolean {
    return true;
  }

  apply(): void {
    this.saved.set(this.confirmSolve());
  }

  cancel(): void {
    this.load();
  }
}
