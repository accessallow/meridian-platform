# ADR 005: Testing strategy

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The specification requires Vitest for unit tests (the Angular CLI default), Playwright for end-to-end
tests, at least 90% coverage of `@meridian/core`, the most thorough tests on Lookup, and a green check
at the end of every phase.

## Decision

- **Unit tests** use Vitest through the Angular CLI builder `@angular/build:unit-test`, with the jsdom
  environment and Vitest globals (`describe`, `it`, `expect`). Each project has a `test` target.
  `npm test` runs `ng test --no-watch`, which runs every project in turn and fails if any project fails.
  Spec files sit next to the code they test as `*.spec.ts`.
- **Coverage** uses `@vitest/coverage-v8` (`npm run test:coverage`). CI runs with coverage. Phase 1 adds
  a 90% threshold for `@meridian/core`, and thresholds for other libraries follow as they get real code.
- **Platform tests boot real modules.** From Phase 1, `@meridian/testing` provides
  `createTestPlatform({ modules })`, which boots a headless platform. Module tests use it rather than
  mocking the platform. Only spec files may import `@meridian/testing`, which the boundary check enforces.
- **End-to-end tests** use Playwright with Chromium, in `e2e/`, against `ng serve crm-studio` on port 4310. Playwright starts the server, or reuses a running one outside CI. Docking tests (Phase 3), demo
  tests (Phase 9) and axe accessibility checks (Phase 10) go here.
- **Tooling tests** use `node:test` (`tools/**/*.test.mjs`), for example the boundary self-test, so the
  tools need no extra dependencies.
- **The quality gate** is `npm run ci`, which runs the format check, lint, typecheck, boundary self-test,
  boundaries, unit tests with coverage, build, and e2e in that order. A phase is complete only when it
  passes.

## Consequences

- `ng test` runs the projects one after another, about 55 seconds for the 16 Phase 0 projects. If this
  becomes a bottleneck, the options are a Vitest workspace or running only affected projects. Either
  change needs an ADR.
- Tests that need a real browser API that jsdom lacks (layout, drag-and-drop geometry) go in Playwright
  rather than being mocked in unit tests.
