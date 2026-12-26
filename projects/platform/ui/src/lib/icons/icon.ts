import { Component, computed, inject, input } from '@angular/core';
import { iconColor, IconRef, IconService } from './icon-service';

/**
 * An icon from the `Icons` registry folder. Decorative by default (hidden from assistive
 * technology); give it a `label` when the icon alone carries meaning.
 */
@Component({
  selector: 'mp-icon',
  template: `
    <svg
      [attr.viewBox]="icon().viewBox ?? '0 0 24 24'"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.fill]="icon().filled ? 'currentColor' : 'none'"
      [attr.stroke]="icon().filled ? 'none' : 'currentColor'"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      focusable="false"
      aria-hidden="true"
    >
      @for (path of icon().paths; track $index) {
        <path [attr.d]="path" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      vertical-align: middle;
    }
  `,
  host: {
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': 'label() ? null : "true"',
    '[attr.data-icon]': 'name()',
    '[style.color]': 'color()',
  },
})
export class Icon {
  private readonly icons = inject(IconService);

  /** The icon name. */
  readonly name = input.required<IconRef>();
  /** Size in pixels. Default 16. */
  readonly size = input(16);
  /** Accessible name, for icons that carry meaning on their own. */
  readonly label = input<string>('');

  protected readonly icon = computed(() => this.icons.resolve(this.name()));
  protected readonly color = computed(() => iconColor(this.icon()));
}
