# Mission Control: progress

Phases from [`00-plan.md`](00-plan.md) §8. A phase is done when `npm run ci` is green and it is
committed.

## M0: Foundation

- [x] `projects/mission/*` in the workspace, with the `@mc` scope, the `mc` prefix and its lint
      rules (ADR 030)
- [x] Boundary rules `platform-not-to-mission` and `applications-apart`, each with a planted
      violation in the self-test; the descriptor check knows the `@mc/` scope
- [x] `@mc/branding`: the name, logo and colours, with contrast checked in both themes
- [x] `@mc/studio`: a branded shell with a Welcome document that says what is simulated
- [x] One production build runs from any folder of a static host; `npm run site:mission` serves it
      at `/demo/`
- [x] e2e against that build at `/some/path/`: no failed requests and none outside the folder, the
      plugin catalogue, the layout after a reload, axe in both themes

**Known limitations**

- The plugin catalogue is empty until M5. Loading a remote plugin from a static host is not proven
  yet, only reading the catalogue.
- The federation build warns that it shares only the Angular entry points the host imports, so a
  plugin that needs another would load its own Angular. To settle in M5.
- Nothing is deployed. GitHub Pages is set up in M6.
- CRM Studio's "starts in under 2 seconds" test measured 2,019 ms once, with the other e2e tests
  running beside it; on its own it passed five times out of five. If it recurs as Mission
  Control's tests grow, the performance tests should run by themselves.
