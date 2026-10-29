# ADR 002: Workspace layout and toolchain

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

The specification asks for an Angular CLI multi-project workspace with npm workspaces, Angular 22,
strict TypeScript with `noUncheckedIndexedAccess`, and the layout `meridian/projects/{platform,crm,templates}`.
Versions were checked with `npm view` on 2026-10-29:

| Package                                           | Latest                    | Adopted      |
| ------------------------------------------------- | ------------------------- | ------------ |
| `@angular/core`                                   | 22.2.3                    | `~22.2.0`    |
| `@angular/cli`, `@angular/build`, `@angular/cdk`  | 22.2.5                    | `~22.2.0`    |
| `@angular-architects/native-federation`           | 22.2.4                    | see ADR 004  |
| `typescript`                                      | **7.0.2**                 | **`~6.0.3`** |
| `vitest`                                          | 5.0.5                     | `^5.0.5`     |
| `@playwright/test`                                | 1.64.1                    | `^1.64.1`    |
| `eslint` / `angular-eslint` / `typescript-eslint` | 10.13.0 / 22.6.0 / 8.72.1 | same         |
| `dependency-cruiser`                              | 18.7.0                    | `^18.7.0`    |

## Decision

1. **The repository root is the workspace root.** The spec's `meridian/` folder is this repository.
   The two source specifications live verbatim in `docs/spec/`.
2. **Angular CLI multi-project workspace plus npm workspaces.** `package.json` declares the workspaces
   `projects/platform/*` and `projects/crm/*`. Each project has its own `package.json`, which states its
   dependencies on other workspace packages (see ADR 003). npm links workspace packages into
   `node_modules`. The lockfile contains only `"link": true` entries for `@meridian/*` and `@crm/*`.
3. **Package names.** Platform libraries are `@meridian/<name>` (`projects/platform/<name>`). CRM
   projects are `@crm/<name>` (`projects/crm/<name>`), and the host app is `@crm/studio`
   (`projects/crm/app`, Angular project `crm-studio`). Every package is `private: true` and is never
   published. Real npm scopes with these names may exist, so publishing would need a scope we own.
4. **Sources, not builds, during development.** The root `tsconfig.json` maps each `@meridian/*` to its
   `src/public-api.ts`. The app, unit tests, lint, type-checking and the IDE all see live sources, with
   no build-before-use step.
5. **Libraries still package with ng-packagr.** ng-packagr cannot compile sources from outside a
   library, so library packaging (`build:production`) uses `tsconfig.lib.prod.json`. That file extends the
   root `tsconfig.lib.prod.json`, which maps `@meridian/*` to `dist/`. `npm run build` (`tools/build.mjs`)
   builds libraries in topological order from the declared dependencies. Packaging proves that each
   public API is self-contained and compiles in partial mode. The `build:development` configuration
   points at `tsconfig.lib.json` (source paths). The unit-test builder reads it.
6. **TypeScript is pinned to `~6.0.3`, not 7.x.** `@angular/compiler-cli` 22.2 and `@angular/build` 22.2
   both declare `typescript: ">=6.0 <6.1"`, and `typescript-eslint` 8.72 declares `<6.1.0`. We move to 7.x
   when Angular supports it.
7. **Angular is pinned with `~22.2.0`.** Native Federation 22.2.x declares `@angular/build ~22.2.0`, so
   Angular minors move together with Native Federation.
8. **`rootDir: "."` in the root tsconfig.** TypeScript 6 defaults `rootDir` to the folder of each
   tsconfig. A library spec importing a sibling library's sources then fails with TS6059. Anchoring
   `rootDir` at the workspace root fixes this for every project.
9. **Strictness.** `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`,
   `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, plus Angular
   `strictTemplates`, `strictInjectionParameters`, `strictInputAccessModifiers` and `typeCheckHostBindings`.
10. **Node 24 or later** (`engines`), npm 10.
11. **Tooling scripts** live in `tools/` as plain ES modules (`.mjs`) with JSDoc types. They have no build
    step and depend on nothing beyond the dev dependencies.

## Consequences

- Adding a library means one line in each of `tsconfig.json` and `tsconfig.lib.prod.json`.
  `CLAUDE.md` gives the full checklist.
- Each platform library scaffold exports a `<NAME>_PACKAGE` placeholder that imports its declared
  dependencies. This gives the boundary check real edges until module descriptors replace them.
- When TypeScript 7 support arrives, revisit decision 6 in a new ADR.
