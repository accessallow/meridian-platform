# ADR 014: Plugins, the catalogue and the federation loader

- **Status:** Accepted (implements ADR 004)
- **Date:** 2026-10-30

## Context

Phase 8 builds the specification's section 11, the NetBeans update centre:

- allow-listed catalogues of plugins with integrity hashes;
- Native Federation loading remote modules that share the host's singletons;
- a Plugin Manager with Available, Installed and Updates, a dependency preview and a licence step;
- persistence of installed plugins across restarts.

ADR 004 chose `@angular-architects/native-federation` and deferred the installation to this phase.

## Decision

### Native Federation, re-verified

- **Version check.** On 2026-10-30, `npm view` still gives 22.2.4, with peers
  `@angular/build ~22.2.0` and `@angular/localize ~22.2.0`. It is installed as a dev dependency.
  `@angular/localize` is pinned to the installed Angular version (22.2.3), because 22.2.4 would
  need a newer compiler.
- **The host.** The `init` schematic made CRM Studio a dynamic host: the `build` and `serve`
  targets use the federation builder, `esbuild` and `serve-original` keep the Angular ones, and
  `main.ts` calls `initFederation()` before importing `bootstrap.ts`.
- **The remote.** `projects/crm/plugin-reports` (`crm.reports`, Angular project
  `plugin-reports`) is a separately built remote. It exposes `./plugin`, whose `plugin` export is
  the module descriptor.
- **Shared singletons.** Both configurations share every npm package used (`shareAll`:
  singleton, strict version) and the `@meridian/*` path mappings (`mappingsFromWorkspace`), so a
  plugin uses the host's Angular, CDK, RxJS and platform instances. The end-to-end test proves it:
  the plugin's view renders inside the host's window system.
  - `features.integrityHashes` is on, so the build records hashes for the shared and exposed
    chunks.
  - `@angular/cdk/schematics` is skipped, because the CDK's secondary entry points include
    Node-only code that breaks the browser build.
- **One federation runtime.** The shared `@meridian/*` bundles contain their own copy of the
  federation helpers, so the module-level `loadRemoteModule` inside `@meridian/plugins` never
  sees the host's `initFederation()` and waits forever.
  - The application therefore passes the `initFederation()` result to the platform:
    `PLUGIN_LOADER` is `new FederationPluginLoader(federationImporter(federation))`.
  - `federationImporter` calls the runtime's `initRemoteEntry(url, { name })` and then its
    `loadRemoteModule`. Without a runtime the loader fails with that instruction instead of
    hanging.

### The catalogue

A catalogue is JSON: `{ "plugins": [ … ] }`. Each entry has `id`, `version`, `displayName`,
`description`, `provider`, `licence` (`name`, `text`, `url`), `dependencies` (module ids and
ranges, as in the descriptor), `remoteEntry`, `exposedModule` and `integrity`
(`sha256-`/`sha384-`/`sha512-` and the base64 digest). `readCatalogue` validates the entries:

- An entry is skipped, with a reason, if its id or version is invalid or its integrity hash is
  missing.
- `remoteEntry` resolves against the catalogue URL and must have the catalogue's origin.

### Loading

`FederationPluginLoader.load(entry)` fetches the remote entry and compares its digest with the
catalogue's integrity value; a mismatch refuses the plugin. Only then does it import the exposed
module. The exported descriptor must have the entry's id and version.

### `PluginService` (the update centre)

- **Catalogues.** `refresh()` reads every URL in `PLUGIN_CATALOGS`, which moved to
  `@meridian/core` so that `@meridian/plugins` need not depend on the shell. It keeps the newest
  version of each id and reports the problems.
- **The plan.** `plan(id)` is the dependency preview. It lists the catalogue plugins to install,
  dependencies first, and the installed modules that would be enabled. It explains missing
  dependencies, version conflicts and cycles.
  - The module system's own plan cannot be used before the code is loaded, so the catalogue's
    `dependencies` are the source. They must match the descriptor; the plugin server derives
    them from `plugin.ts`.
- **Operations.**
  - `install()` loads every planned plugin, installs the descriptors and enables them.
  - `uninstall()`, `enable()` and `disable()` go through `ModuleManager`. Its persisted choices
    remember whether a plugin is disabled.
  - `update()` disables the plugin and its dependents, installs the new descriptor and enables
    them again, without a page reload.
- **Persistence and restore.**
  - The installed entries are stored through `StorageService`.
  - `restore()` loads them again. Entries whose catalogue is no longer allow-listed are dropped,
    and failures are kept in `loadFailures`.
  - Restoring is a `StartupTask` service, a new core capability. The shell awaits startup tasks
    after the modules activate and before it restores the window layout, so a plugin's views can
    be part of it. It cannot run in `activate`: enabling modules from inside an activation would
    wait on itself.

### The Plugin Manager

- **The view.** `meridian.pluginManager` (Tools › Plugins) has Available, Installed and Updates
  tabs, with a row per plugin: name, description, id, licence, provider, version and status.
  Each row offers Install; Enable or Disable and Uninstall (after a confirmation); or Update.
  Catalogue problems are listed below the rows.
- **The install wizard.** Installing runs a wizard (ADR 011):
  - Plugins to Install shows the plan, and its problems keep Next disabled.
  - Licence Agreements shows each licence and an acceptance checkbox.
  - Finish installs with progress.

### Serving plugins

- **The plugin server.** `tools/plugin-server.mjs` (port 4311) serves the built remotes and
  `/catalog.json`. It computes each remote entry's SHA-384 at request time from the build
  output, and builds missing remotes first.
- **Scripts.** `npm start` runs it with the CRM Studio dev server, and Playwright starts both.
- **CRM Studio** allow-lists `http://localhost:4311/catalog.json`.

## Consequences

- The specification's "integrity hash" covers the remote entry. The chunks it references are
  covered by Native Federation's own integrity hashes (`features.integrityHashes`). A deployment
  should also serve plugins over HTTPS with a Content Security Policy (`docs/guide/security.md`).
- Plugin code runs with the application's full privileges; the allow-list is the trust boundary.
- Catalogue dependencies and descriptor dependencies can drift. The loader checks only the id and
  version, and the module resolver reports any remaining mismatch after loading.
- Uninstalling or updating does not unload JavaScript already evaluated. A plugin's code stays in
  memory until the page reloads, but its module, contributions and services are gone.
