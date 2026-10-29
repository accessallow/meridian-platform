# ADR 016: Storage fallback, accessibility and performance checks

- **Status:** Accepted
- **Date:** 2026-10-30

## Context

Phase 10 asks for an accessibility pass with axe, performance checks (startup under 2 seconds
with every CRM module, tree virtualisation with 10,000 nodes, a lazy-chunk test) and a final
cleanup. Separately, a user's browser hung on the splash screen at "Loading settings…": opening
IndexedDB never answered, and startup waited on it forever.

## Decision

- **Storage falls back to memory.** `IndexedDbStorage` gives opening the database a time limit
  (`openTimeoutMs`, 5 seconds by default) and also catches open errors.
  - On either, it keeps values in memory for the session and reports why in
    `StorageService.unavailable`.
  - The shell logs a warning and shows "Settings could not be loaded. Changes in this session
    will not be saved." in the status bar.
  - The application always starts. A database that opens after the time limit is closed again.
- **Accessibility in CI.** `e2e/accessibility.spec.ts` runs axe (`@axe-core/playwright`) with
  the WCAG 2.0, 2.1 and 2.2 A and AA rules on:
  - the workbench, in light and dark, with the explorer, a customer editor, Properties and the
    Navigator;
  - the New wizard, Options (including Keymap) and About;
  - the Plugin Manager, the Output window, a notification balloon and the notification centre.

  The one finding, the notification bell's visible count not matching its accessible name, was
  fixed by drawing the count with CSS.

- **Performance in CI.** `e2e/performance.spec.ts` measures:
  - **Startup:** the shell marks `meridian:ready` once the layout is restored. The test requires
    it within 2 seconds of navigation, and module resolution and activation (23 modules) within
    2 seconds.
  - **Lazy loading:** the test records every script the page loads. At startup none may contain
    the Options dialog, the Plugin Manager, the wizard frame, the Output window, the MultiView
    editor, the customer form or the Sales Dashboard. The Options dialog's code must arrive when
    the dialog opens.
  - **Virtualisation:** the 10,000-node check stays in `e2e/explorer.spec.ts`.
- **The developer guide** is in `docs/guide/` (see its README).

## Consequences

- Without working IndexedDB the application is usable but forgets everything at reload, and says
  so.
- The performance limits are measured against the development server, which is slower than a
  production build, so they hold with margin in production.
- The lazy-chunk test relies on component selectors appearing in the loaded scripts, which holds
  for both development and production builds, because Angular keeps selectors as strings.
