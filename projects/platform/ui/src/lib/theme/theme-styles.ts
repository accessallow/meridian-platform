import { Component, ViewEncapsulation } from '@angular/core';

/**
 * The Meridian design tokens and base styles, as global CSS custom properties.
 *
 * Render `<mp-theme-styles />` once (the shell's main window does). Tokens live on `:root` so that
 * overlays (menus, dialogs), which the CDK attaches to `<body>`, are themed too. The dark theme
 * follows the operating system unless `data-mp-theme` on the root element forces a theme, and
 * `data-mp-density="comfortable"` enlarges controls. Branding overrides any token.
 */
@Component({
  selector: 'mp-theme-styles',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
  styles: `
    :root {
      color-scheme: light;
      --mp-font-family: system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif;
      --mp-font-family-mono: ui-monospace, 'Cascadia Mono', Consolas, monospace;
      --mp-font-size: 13px;
      --mp-font-size-small: 12px;
      --mp-line-height: 1.4;
      --mp-space-1: 2px;
      --mp-space-2: 4px;
      --mp-space-3: 8px;
      --mp-space-4: 12px;
      --mp-space-5: 16px;
      --mp-radius: 3px;
      --mp-control-height: 24px;
      --mp-icon-size: 16px;

      --mp-color-background: #f3f3f3;
      --mp-color-surface: #ffffff;
      --mp-color-chrome: #e9e9eb;
      --mp-color-text: #1e1e1e;
      --mp-color-text-muted: #5a5a5a;
      --mp-color-text-disabled: #8c8c8c;
      --mp-color-border: #c4c4c8;
      --mp-color-accent: #0b5cad;
      --mp-color-accent-text: #ffffff;
      --mp-color-hover: rgba(0, 0, 0, 0.07);
      --mp-color-pressed: rgba(0, 0, 0, 0.14);
      --mp-color-selected: #cce0f7;
      --mp-color-focus: #0b5cad;
      --mp-color-danger: #b3261e;
      --mp-color-warning: #8a5300;
      --mp-shadow-popup: 0 4px 16px rgba(0, 0, 0, 0.2);
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-mp-theme='light']) {
        color-scheme: dark;
        --mp-color-background: #1f1f22;
        --mp-color-surface: #26262a;
        --mp-color-chrome: #2f2f34;
        --mp-color-text: #e6e6e6;
        --mp-color-text-muted: #a8a8ad;
        --mp-color-text-disabled: #77777c;
        --mp-color-border: #47474d;
        --mp-color-accent: #4c9be8;
        --mp-color-accent-text: #0d1b2a;
        --mp-color-hover: rgba(255, 255, 255, 0.08);
        --mp-color-pressed: rgba(255, 255, 255, 0.16);
        --mp-color-selected: #24476b;
        --mp-color-focus: #6aaef0;
        --mp-color-danger: #f2857b;
        --mp-color-warning: #e3b15a;
        --mp-shadow-popup: 0 4px 16px rgba(0, 0, 0, 0.6);
      }
    }

    :root[data-mp-theme='dark'] {
      color-scheme: dark;
      --mp-color-background: #1f1f22;
      --mp-color-surface: #26262a;
      --mp-color-chrome: #2f2f34;
      --mp-color-text: #e6e6e6;
      --mp-color-text-muted: #a8a8ad;
      --mp-color-text-disabled: #77777c;
      --mp-color-border: #47474d;
      --mp-color-accent: #4c9be8;
      --mp-color-accent-text: #0d1b2a;
      --mp-color-hover: rgba(255, 255, 255, 0.08);
      --mp-color-pressed: rgba(255, 255, 255, 0.16);
      --mp-color-selected: #24476b;
      --mp-color-focus: #6aaef0;
      --mp-color-danger: #f2857b;
      --mp-color-warning: #e3b15a;
      --mp-shadow-popup: 0 4px 16px rgba(0, 0, 0, 0.6);
    }

    :root[data-mp-density='comfortable'] {
      --mp-font-size: 14px;
      --mp-control-height: 30px;
      --mp-space-2: 6px;
      --mp-space-3: 10px;
    }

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
export class ThemeStyles {}
