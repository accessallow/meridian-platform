import { Component, inject } from '@angular/core';
import { Button, Icon, IconButton } from '@meridian/ui';
import { ToolbarsService } from '../toolbars';

/**
 * The content of View › Customize Toolbars: every toolbar with a checkbox, and its buttons with
 * a checkbox and Move Up and Move Down. Changes apply at once and persist in the user overlay;
 * Reset Toolbars restores the defaults.
 */
@Component({
  selector: 'mp-toolbar-customizer',
  imports: [Button, Icon, IconButton],
  template: `
    @for (toolbar of toolbars.toolbars(); track toolbar.id) {
      <fieldset>
        <legend>
          <label>
            <input
              type="checkbox"
              [checked]="toolbar.visible"
              (change)="toolbars.setVisible(toolbar.id, !toolbar.visible)"
            />
            {{ toolbar.label }}
          </label>
        </legend>
        <ul [attr.aria-label]="toolbar.label + ' buttons'">
          @for (item of toolbars.items(toolbar.folder); track item.id; let first = $first) {
            <li>
              <label>
                <input
                  type="checkbox"
                  [checked]="item.visible"
                  (change)="toolbars.setItemVisible(toolbar.folder, item.id, !item.visible)"
                />
                @if (item.icon; as icon) {
                  <mp-icon [name]="icon" [size]="14" />
                }
                {{ item.label }}
              </label>
              @if (item.visible) {
                <span class="moves">
                  <button
                    mpIconButton
                    type="button"
                    icon="arrow-up"
                    [size]="14"
                    [label]="'Move ' + item.label + ' up'"
                    [disabled]="first"
                    (click)="toolbars.moveItem(toolbar.folder, item.id, -1)"
                  ></button>
                  <button
                    mpIconButton
                    type="button"
                    icon="arrow-down"
                    [size]="14"
                    [label]="'Move ' + item.label + ' down'"
                    (click)="toolbars.moveItem(toolbar.folder, item.id, 1)"
                  ></button>
                </span>
              }
            </li>
          }
        </ul>
      </fieldset>
    }
    <button mpButton type="button" (click)="toolbars.reset()">Reset Toolbars</button>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-4);
      min-inline-size: 360px;
    }
    fieldset {
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      font-weight: 600;
    }
    ul {
      margin: var(--mp-space-2) 0 0;
      padding-inline-start: var(--mp-space-5);
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--mp-space-3);
    }
    label {
      display: inline-flex;
      align-items: center;
      gap: var(--mp-space-2);
    }
    button[mpButton] {
      align-self: flex-start;
    }
  `,
})
export class ToolbarCustomizer {
  protected readonly toolbars = inject(ToolbarsService);
}
