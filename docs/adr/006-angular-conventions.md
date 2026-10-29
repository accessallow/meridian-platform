# ADR 006: Angular conventions

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The specification requires standalone components only, signals for state, zoneless change detection,
OnPush everywhere, the built-in control flow, `inject()` rather than constructor injection, and no
NgModules. Angular 22 already defaults to several of these.

## Decision

| Convention                 | How it is achieved                                                                                                                                                                                                                             | Enforced by                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Zoneless                   | Angular 22 is zoneless by default, and `zone.js` is not installed. Never add `provideZoneChangeDetection`.                                                                                                                                     | No `zone.js` dependency                                     |
| OnPush                     | OnPush is the Angular 22 default, so we **do not** write `changeDetection` explicitly. Opting out (`Eager` or the deprecated `Default`) is forbidden.                                                                                          | `@angular-eslint/prefer-on-push-component-change-detection` |
| Standalone only            | Standalone is the default. `standalone: false` is forbidden.                                                                                                                                                                                   | `@angular-eslint/prefer-standalone`                         |
| No NgModules               | Importing `NgModule` from `@angular/core` is forbidden.                                                                                                                                                                                        | `no-restricted-imports`                                     |
| Signals                    | `input()`, `output()`, `model()`, `viewChild()` and similar, plus `signal`, `computed`, `linkedSignal` and `resource` for state. No decorator inputs or outputs.                                                                               | `@angular-eslint/prefer-signals`                            |
| `inject()`                 | No constructor parameter injection.                                                                                                                                                                                                            | `@angular-eslint/prefer-inject`                             |
| Control flow               | `@if`, `@for` and `@switch`, never `*ngIf` or `*ngFor`.                                                                                                                                                                                        | `@angular-eslint/template/prefer-control-flow`              |
| Selector prefixes          | Platform code uses `mp-` elements and `mp` attributes. CRM code uses `crm-` and `crm`.                                                                                                                                                         | `@angular-eslint/component-selector`, `directive-selector`  |
| No `any` without a reason  | An `eslint-disable` comment must give a description.                                                                                                                                                                                           | `no-explicit-any`, `eslint-comments/require-description`    |
| No direct browser storage  | `localStorage`, `sessionStorage` and `indexedDB` are allowed only in `@meridian/core`'s `src/lib/storage/`.                                                                                                                                    | `no-restricted-globals`, `no-restricted-properties`         |
| No direct DOM manipulation | Only directives (and platform internals that wrap the DOM in a directive or service) touch the DOM.                                                                                                                                            | Code review                                                 |
| Components                 | Inline templates and styles for small components, and separate files when a template outgrows about 40 lines. Files are named after their export, for example `tree-view.ts` exports `TreeView`. Angular 22 CLI style: no `.component` suffix. | Code review                                                 |

## Consequences

- An upgrade that changes a default (for example a future zoneless or OnPush default) is re-checked
  against this table.
- The rules apply to the sample app too. CRM Studio uses only platform widgets (no Angular Material).
