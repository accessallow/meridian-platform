import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { NgComponentOutlet } from '@angular/common';
import { Component, inject, Type } from '@angular/core';
import { I18nService, msg } from '@meridian/core';
import { Button } from '@meridian/ui';
import { PropertyEditorContext } from './property-editor';

/** What the custom editor dialog shows. */
export interface CustomEditorData {
  readonly context: PropertyEditorContext;
  readonly component: Type<unknown>;
}

/**
 * The dialog of a property's custom editor (its "…" button). The editor component gets the
 * same `context` input as an inline editor and commits through it.
 */
@Component({
  selector: 'mp-custom-editor-dialog',
  imports: [NgComponentOutlet, Button],
  template: `
    <h2 class="mp-title" [id]="titleId">{{ data.context.label() }}</h2>
    <div class="mp-body">
      <ng-container *ngComponentOutlet="data.component; inputs: { context: data.context }" />
    </div>
    @if (data.context.error(); as error) {
      <p class="mp-error" role="alert">{{ error }}</p>
    }
    <div class="mp-buttons">
      <button mpButton variant="primary" type="button" (click)="close()">{{ closeLabel() }}</button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-3);
      padding: var(--mp-space-4);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .mp-title {
      margin: 0;
      font-size: inherit;
      font-weight: 600;
    }
    .mp-error {
      margin: 0;
      color: var(--mp-color-danger);
    }
    .mp-buttons {
      display: flex;
      justify-content: flex-end;
    }
  `,
  host: { role: 'document', '[attr.aria-labelledby]': 'titleId' },
})
export class CustomEditorDialog {
  protected readonly data = inject<CustomEditorData>(DIALOG_DATA);
  private readonly ref = inject(DialogRef);
  protected readonly titleId = `${this.data.context.inputId}-dialog-title`;
  protected readonly closeLabel = inject(I18nService).text(msg('meridian.explorer.close'));

  close(): void {
    this.ref.close();
  }
}
