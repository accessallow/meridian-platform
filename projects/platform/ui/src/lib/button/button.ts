import { booleanAttribute, Component, input } from '@angular/core';
import { Icon } from '../icons/icon';
import { IconRef } from '../icons/icon-service';

const BUTTON_STYLES = `
  :host {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--mp-space-2);
    min-block-size: var(--mp-control-height);
    padding-inline: var(--mp-space-3);
    font: inherit;
    color: var(--mp-color-text);
    background: var(--mp-color-surface);
    border: 1px solid var(--mp-color-control-border);
    border-radius: var(--mp-radius);
    cursor: default;
    user-select: none;
  }
  /* Hover and pressed tint the button's own background instead of replacing it, so primary
     buttons keep their accent colour and every button stays opaque. */
  :host(:hover:not(:disabled)) {
    background-image: linear-gradient(var(--mp-color-hover), var(--mp-color-hover));
  }
  :host(:active:not(:disabled)),
  :host([aria-pressed='true']) {
    background-image: linear-gradient(var(--mp-color-pressed), var(--mp-color-pressed));
  }
  :host(:disabled) {
    color: var(--mp-color-text-disabled);
  }
  :host(.mp-primary) {
    color: var(--mp-color-accent-text);
    background-color: var(--mp-color-accent);
    border-color: var(--mp-color-accent);
  }
  :host(.mp-primary:disabled) {
    opacity: 0.5;
  }
  :host(.mp-quiet) {
    background: transparent;
    border-color: transparent;
  }
`;

/** A text button: `<button mpButton>Save</button>`, or `<button mpButton variant="primary">`. */
@Component({
  selector: 'button[mpButton]',
  template: `
    @if (icon(); as name) {
      <mp-icon [name]="name" />
    }
    <ng-content />
  `,
  imports: [Icon],
  styles: BUTTON_STYLES,
  host: {
    '[class.mp-primary]': 'variant() === "primary"',
    '[class.mp-quiet]': 'variant() === "quiet"',
  },
})
export class Button {
  readonly variant = input<'default' | 'primary' | 'quiet'>('default');
  readonly icon = input<IconRef | null>(null);
}

/**
 * A square icon-only button, as used in toolbars. `label` becomes its accessible name and its
 * tooltip; set `pressed` for a toggle button.
 */
@Component({
  selector: 'button[mpIconButton]',
  template: `<mp-icon [name]="icon()" [size]="size()" />`,
  imports: [Icon],
  styles: [
    BUTTON_STYLES,
    `
      :host {
        min-inline-size: var(--mp-control-height);
        padding: 0;
        background: transparent;
        border-color: transparent;
      }
    `,
  ],
  host: {
    '[attr.aria-label]': 'label()',
    '[attr.title]': 'tooltip() || label()',
    '[attr.aria-pressed]': 'pressed() === null ? null : pressed()',
  },
})
export class IconButton {
  readonly icon = input.required<IconRef>();
  readonly label = input.required<string>();
  /** Longer tooltip, e.g. including the keyboard shortcut. Default: the label. */
  readonly tooltip = input('');
  readonly size = input(16);
  /** `true`/`false` for a toggle button; `null` for a plain button. */
  readonly pressed = input<boolean | null, unknown>(null, {
    transform: (v: unknown) => (v === null || v === undefined ? null : booleanAttribute(v)),
  });
}
