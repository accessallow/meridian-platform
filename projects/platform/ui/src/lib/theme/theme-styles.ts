import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, ViewEncapsulation } from '@angular/core';
import { ThemeService } from './theme-service';
import { platformThemeCss, themeRules } from './tokens';

/**
 * The Meridian design tokens and base styles, as global CSS custom properties.
 *
 * Render `<mp-theme-styles />` once (the shell's main window does). Tokens live on `:root` so that
 * overlays (menus, dialogs), which the CDK attaches to `<body>`, are themed too. The token rules
 * come from `tokens.ts` and the branding's overrides, in a `<style>` element in the document
 * head. The component also applies the {@link ThemeService} choices to the root element:
 * `data-mp-theme` (unless the theme follows the system), `data-mp-density`,
 * `data-mp-contrast="high"` and the base font size.
 */
@Component({
  selector: 'mp-theme-styles',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
  styles: `
    .mp-root {
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      line-height: var(--mp-line-height);
      color: var(--mp-color-text);
      background: var(--mp-color-background);
    }

    .mp-root :focus-visible,
    .cdk-overlay-container :focus-visible {
      outline: 2px solid var(--mp-color-focus);
      outline-offset: -2px;
    }

    /*
     * Fields measure their height from the border box, as selects already do, so a text, number
     * or date field and a select with the same min-block-size are the same height. Zero
     * specificity: a component's own rule always wins.
     */
    :where(.mp-root, .cdk-overlay-container)
      :where(
        input:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file']),
        select,
        textarea
      ) {
      box-sizing: border-box;
    }

    /*
     * Check boxes and radio buttons in the theme's colours, at the size of the text. Radio buttons
     * are all :indeterminate while none of their group is chosen, which must not look chosen.
     */
    :is(.mp-root, .cdk-overlay-container) :is(input[type='checkbox'], input[type='radio']) {
      appearance: none;
      display: inline-grid;
      place-content: center;
      box-sizing: border-box;
      inline-size: 14px;
      block-size: 14px;
      vertical-align: middle;
      font: inherit;
      color: var(--mp-color-accent-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-control-border);
      border-radius: 2px;
    }
    :is(.mp-root, .cdk-overlay-container) input[type='radio'] {
      border-radius: 50%;
    }
    :is(.mp-root, .cdk-overlay-container) :is(input[type='checkbox'], input[type='radio'])::before {
      content: '';
      inline-size: 8px;
      block-size: 8px;
      background: currentColor;
      transform: scale(0);
    }
    :is(.mp-root, .cdk-overlay-container) input[type='checkbox']::before {
      clip-path: polygon(12% 50%, 0 64%, 38% 100%, 100% 22%, 86% 8%, 38% 72%);
    }
    :is(.mp-root, .cdk-overlay-container) input[type='checkbox']:indeterminate::before {
      clip-path: inset(38% 0);
      transform: scale(1);
    }
    :is(.mp-root, .cdk-overlay-container) input[type='radio']::before {
      inline-size: 6px;
      block-size: 6px;
      border-radius: 50%;
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(input[type='radio']:checked, input[type='checkbox']:is(:checked, :indeterminate)) {
      background: var(--mp-color-accent);
      border-color: var(--mp-color-accent);
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(input[type='checkbox'], input[type='radio']):checked::before {
      transform: scale(1);
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(input[type='checkbox'], input[type='radio']):hover:not(:disabled) {
      border-color: var(--mp-color-accent);
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(input[type='checkbox'], input[type='radio']):focus-visible {
      outline-offset: 1px;
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(input[type='checkbox'], input[type='radio']):disabled {
      color: var(--mp-color-surface);
      background: var(--mp-color-chrome);
      border-color: var(--mp-color-text-disabled);
    }
    :is(.mp-root, .cdk-overlay-container)
      :is(
        input[type='radio']:checked,
        input[type='checkbox']:is(:checked, :indeterminate)
      ):disabled {
      background: var(--mp-color-text-disabled);
    }
    /* Forced colours replace backgrounds, which draw the marks: keep the system's controls. */
    @media (forced-colors: active) {
      :is(.mp-root, .cdk-overlay-container) :is(input[type='checkbox'], input[type='radio']) {
        appearance: auto;
      }
      :is(.mp-root, .cdk-overlay-container)
        :is(input[type='checkbox'], input[type='radio'])::before {
        content: none;
      }
    }

    .cdk-visually-hidden {
      border: 0;
      clip: rect(0 0 0 0);
      height: 1px;
      margin: -1px;
      overflow: hidden;
      padding: 0;
      position: absolute;
      width: 1px;
      white-space: nowrap;
      outline: 0;
      appearance: none;
    }

    /* Menus: shared by the menubar, context menus and toolbar dropdowns. */
    .mp-menu {
      display: flex;
      flex-direction: column;
      min-inline-size: 200px;
      padding-block: var(--mp-space-2);
      font-family: var(--mp-font-family);
      font-size: var(--mp-font-size);
      color: var(--mp-color-text);
      background: var(--mp-color-surface);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
      box-shadow: var(--mp-shadow-popup);
    }
    .mp-menu-item {
      display: grid;
      grid-template-columns: 20px 1fr auto 16px;
      align-items: center;
      gap: var(--mp-space-3);
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-3);
      border: 0;
      font: inherit;
      color: inherit;
      text-align: start;
      background: none;
      cursor: default;
      user-select: none;
    }
    .mp-menu-item:hover:not([aria-disabled='true']),
    .mp-menu-item:focus,
    .mp-menu-item[aria-expanded='true'] {
      background: var(--mp-color-selected);
      outline: none;
    }
    .mp-menu-item[aria-disabled='true'] {
      color: var(--mp-color-text-disabled);
    }
    .mp-menu-shortcut {
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
    }
    .mp-menu-separator {
      block-size: 1px;
      margin-block: var(--mp-space-2);
      background: var(--mp-color-border);
    }
    .mp-mnemonic {
      text-decoration: underline;
    }
  `,
})
export class ThemeStyles {
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(ThemeService);

  constructor() {
    const style = this.styleElement();
    effect(() => {
      const brand = this.theme.brandTokens();
      style.textContent = [
        platformThemeCss(),
        themeRules(brand.light ?? {}, brand.dark ?? {}),
      ].join(' ');
    });
    effect(() => {
      const root = this.document.documentElement;
      const theme = this.theme.theme();
      if (theme === 'system') root.removeAttribute('data-mp-theme');
      else root.setAttribute('data-mp-theme', theme);
      root.setAttribute('data-mp-density', this.theme.density());
      if (this.theme.highContrast()) root.setAttribute('data-mp-contrast', 'high');
      else root.removeAttribute('data-mp-contrast');
      const size = this.theme.fontSize();
      root.style.setProperty('--mp-font-size', `${String(size)}px`);
      root.style.setProperty('--mp-font-size-small', `${String(size - 1)}px`);
    });
  }

  private styleElement(): HTMLStyleElement {
    const existing = this.document.getElementById('mp-theme-tokens');
    if (existing instanceof HTMLStyleElement) return existing;
    const style = this.document.createElement('style');
    style.id = 'mp-theme-tokens';
    this.document.head.prepend(style);
    return style;
  }
}
