# ADR 003: Module boundary enforcement

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

NetBeans enforces module privacy at class-loading time. Only the packages listed in
`OpenIDE-Module-Public-Packages` are visible, and only to modules that declare a dependency. The web has
no class loaders, so the specification asks for a build-time equivalent. A library may import another
library only through its `public-api.ts`, and only if it declares the dependency. A check script must
fail CI on violations. The specification suggests `eslint-plugin-boundaries` or `dependency-cruiser`.

## Decision

**dependency-cruiser plus a small declared-dependency check**, in `tools/boundaries/check-boundaries.mjs`
(`npm run boundaries`). It builds the real import graph, resolves tsconfig `paths` and the npm-workspace
symlinks, and includes type-only imports. It then enforces:

| Rule                         | Meaning                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public-api-only`            | An import into another project must land on that project's `src/public-api.ts`.                                                                         |
| `package-imports-only`       | Another project is imported by package name (`@meridian/core`), never by a relative path.                                                               |
| `declared-dependencies-only` | The imported package must be listed in the importer's `package.json` (`dependencies` or `peerDependencies`; spec files may also use `devDependencies`). |
| `platform-not-to-crm`        | `projects/platform/**` never imports `projects/crm/**`.                                                                                                 |
| `no-testing-in-production`   | Only spec files may import `@meridian/testing`.                                                                                                         |
| `no-circular`                | No import cycles, within or across projects.                                                                                                            |
| `no-unresolvable`            | Every import resolves. This also catches deep imports such as `@meridian/core/src/...`.                                                                 |

`npm run boundaries:selftest` runs `node:test` against `tools/boundaries/fixtures/workspace`. That fixture
plants one violation per rule next to clean files. The test asserts the exact set of findings, so a rule
that silently stops firing fails CI.

ESLint's `no-restricted-imports` also bans `@meridian/*/**` deep imports. This gives editor feedback,
but the dependency-cruiser check is the authority.

**Why the package.json declares dependencies.** The module descriptor (`ModuleDescriptor.dependencies`,
Phase 1) is runtime TypeScript and cannot be read reliably without executing code. The project's
`package.json` is the static declaration that the boundary check reads. In Phase 1 a unit test asserts
that every module descriptor's `dependencies` matches its `package.json` workspace dependencies. Together
these satisfy "import only if declared in the module descriptor". Workspace dependencies of libraries
are `peerDependencies` so that every package shares one instance at runtime. This matters for Native
Federation's shared singletons.

**Why not eslint-plugin-boundaries.** It works per file. Expressing "declared in this project's
package.json" would need custom settings for every project, and it does not detect cycles across
projects. dependency-cruiser checks the whole graph in one pass and runs in about a second.

### Intended platform layering

Declared dependencies are the allowed imports. The initial declarations follow this layering. A module
may need fewer dependencies once it is built, and adding one is a deliberate change.

| Package               | Builds on                                                    |
| --------------------- | ------------------------------------------------------------ |
| `core`                | none                                                         |
| `ui`                  | core                                                         |
| `testing`             | core (later: whatever it boots)                              |
| `actions`, `progress` | core, ui                                                     |
| `dialogs`             | core, ui, actions                                            |
| `notifications`       | core, ui, actions                                            |
| `windows`             | core, ui, actions                                            |
| `nodes`               | core, actions                                                |
| `explorer`            | core, ui, actions, nodes, windows, dialogs                   |
| `output`              | core, ui, actions, windows                                   |
| `resources`           | core, ui, actions, nodes, windows, dialogs, explorer         |
| `options`, `plugins`  | core, ui, actions, windows, dialogs                          |
| `shell`               | core, ui, actions, windows, dialogs, progress, notifications |

ADR 011 added `actions` to `dialogs` (File › New…) and `dialogs` to `explorer` (the Delete
confirmation). ADR 012 added `ui`, `dialogs` and `explorer` to `resources`.

## Consequences

- Adding a cross-project import is a two-step change: declare the dependency, then import it. The
  checker's message says exactly what to add.
- The `friends` list (semi-public APIs) is not enforced yet. If a friend API is introduced, it gets its
  own secondary entry point (for example `@meridian/windows/friend`) plus a rule limiting who may import
  it. That decision gets its own ADR.
- The tsconfig-paths resolver resolves `paths` against the working directory, so the checker switches to
  the workspace root while it runs and restores the directory afterwards.
