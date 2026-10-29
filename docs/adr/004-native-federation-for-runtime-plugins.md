# ADR 004: Native Federation for runtime plugins

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Installing a plugin after deployment (the NetBeans Auto Update and `.nbm` equivalent) means loading
separately built bundles that share the host's singletons: Angular, the CDK, RxJS and every
`@meridian/*` package. Only then can a remote plugin see the same Lookup and registries. The
specification prefers `@angular-architects/native-federation` if it supports Angular 22. Otherwise it
asks for a hand-written import-map loader with dynamic `import()`.

## Decision

Adopt **`@angular-architects/native-federation` 22.2.x** for `@meridian/plugins` and the `crm.reports`
remote plugin.

The check on 2026-10-29 found version 22.2.4, the latest. Its peer dependencies are
`@angular/build ~22.2.0` and `@angular/localize ~22.2.0`. It depends on `@softarc/native-federation ~4.9`
and `es-module-shims ^2.8`. It is built for Angular 22.2, which this workspace uses (ADR 002).

- We install it in **Phase 8**, when the plugin system is built, and re-check its version and peer
  dependencies then. Nothing before Phase 8 depends on it.
- `@angular/localize` is installed only to satisfy the peer dependency. Meridian's i18n stays runtime and
  ICU-based, as the specification requires, because plugins bring their own message bundles at runtime.
- Shared singletons are Angular, the CDK, RxJS and all `@meridian/*` packages. Native Federation shares
  tsconfig path-mapped libraries, which matches our source-path layout (ADR 002).
- `@meridian/plugins` hides Native Federation behind its own loader interface, so the federation
  mechanism can be swapped without touching the plugin catalogue or the Plugin Manager.

## Consequences

- Angular and Native Federation upgrade together (both use `~22.2`).
- If a future Native Federation release lags an Angular upgrade, the fallback is the minimal
  import-map plus dynamic `import()` loader described in the specification, behind the same interface.
  That switch needs a superseding ADR.
- The plugin security model (allow-listed catalogues, integrity hashes) is documented in
  `docs/guide/security.md` in Phase 8.
