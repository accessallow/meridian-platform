# Meridian Platform

A modular, NetBeans-Platform-style application framework for building large, desktop-class Angular applications.

[![CI](https://github.com/accessallow/meridian-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/accessallow/meridian-platform/actions/workflows/ci.yml)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7.8-B7178C?logo=reactivex&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-1.64-2EAD33?logo=playwright&logoColor=white)

## Overview

Meridian brings the architecture of the Apache NetBeans Platform to the browser: strict modules,
Lookup, a declarative contribution tree, selection as context, capability-based objects, and a
complete application shell with docking windows, explorers, editors and runtime plugins.

**Meridian CRM Studio** is the sample application built on it: customers, orders and products in
a workbench with explorers, documents, a Navigator, wizards, an Output window, and a plugin
installed at runtime.

> **Status:** all phases (0–10) are complete; see [PROGRESS.md](PROGRESS.md). For a walk
> through every feature, follow the [guided tour](docs/guide/tour.md); to build on the platform,
> start with the [developer guide](docs/guide/README.md).

## Highlights

- **Lookup and module system** – `LookupKey`/capability tokens, proxy and fixed lookups, a
  `ModuleManager` with per-module `EnvironmentInjector`s, runtime enable/disable/install/uninstall,
  and a dependency resolver (semver ranges, provides/requires, cycle detection, readable diagnostics).
- **Contribution registry** – merged, signal-backed folders with ordering and a persisted user
  overlay, plus a themed Contribution Inspector for debugging.
- **Application shell** – actions and key bindings (including two-step chords), a docking window
  system with minimised and floating views, toolbars, Quick Search and branding.
- **Nodes and explorers** – a node API, tree/list/icon explorer views, property sheets and standard
  context-menu actions for every node.
- **Resources** – a virtual file system, DataObjects, MultiView editors, savables, undo to saved
  text, and a Source editor with syntax highlighting.
- **Dialogs, progress, output and notifications** – wizards, progress reporting, an Output window
  and a notification history.
- **Options and theming** – an Options dialog, Keymap editor, themes and toolbar customisation.
- **Runtime plugins** – a plugin catalogue, Native Federation loader and Plugin Manager; the
  `crm.reports` plugin (a Sales Dashboard) is built and served separately and installed at runtime.
- **Quality gate** – strict TypeScript, ESLint with zero warnings, an enforced module boundary
  check, Vitest unit tests with coverage thresholds, Playwright end-to-end and axe accessibility
  checks, all run by `npm run ci` and a GitHub Actions workflow.
- **Documented decisions** – 39 Architecture Decision Records and a developer guide.

## Tech Stack

| Area            | Technology                                                               |
| --------------- | ------------------------------------------------------------------------ |
| Framework       | Angular 22 (standalone, zoneless, signals), Angular CDK                  |
| Language        | TypeScript 6 (strict, `noUncheckedIndexedAccess`)                        |
| Runtime plugins | Native Federation (`@angular-architects/native-federation`)              |
| Testing         | Vitest (unit, v8 coverage), Playwright (e2e), axe-core                   |
| Code quality    | ESLint (angular-eslint, typescript-eslint), Prettier, dependency-cruiser |
| Tooling         | npm workspaces, Node.js build/CI scripts, GitHub Actions                 |

## Architecture

```mermaid
flowchart TB
    subgraph App["CRM Studio (host app)"]
        CRM["@crm/* modules<br/>model · data-memory · data-rest · explorer · editor · navigator · actions · branding"]
    end
    Plugin["crm.reports plugin<br/>(remote, Native Federation)"] -. installed at runtime .-> App
    subgraph Platform["@meridian/* platform libraries"]
        Shell["shell · windows · actions"]
        UI["explorer · nodes · dialogs · progress · output · notifications · resources · options · plugins"]
        Core["core: Lookup · modules · registry · lifecycle · storage · i18n"]
        Shell --> UI --> Core
    end
    App --> Platform
```

## Requirements

- Node.js 24 or later, npm 10

## Getting Started

```bash
npm install
npm run e2e:install   # once: installs the Playwright Chromium browser
npm start             # the plugin server (port 4311) and CRM Studio at http://localhost:4200
```

`npm start` builds the remote `crm.reports` plugin on first run, serves it with its catalogue on
port 4311, and starts the CRM Studio dev server on port 4200.

## Commands

| Command                 | Description                                                     |
| ----------------------- | --------------------------------------------------------------- |
| `npm start`             | The plugin server and the CRM Studio dev server together        |
| `npm run plugins`       | Only the plugin server (`--build` rebuilds the plugins)         |
| `npm test`              | Unit tests (Vitest) for every project                           |
| `npm run test:coverage` | Unit tests with coverage and thresholds                         |
| `npm run e2e`           | End-to-end tests (Playwright); starts both servers              |
| `npm run lint`          | ESLint (zero warnings)                                          |
| `npm run format`        | Prettier                                                        |
| `npm run typecheck`     | TypeScript over every project                                   |
| `npm run boundaries`    | The module boundary check                                       |
| `npm run build`         | Libraries in dependency order, then the host app and the plugin |
| `npm run book`          | Builds the Meridian Brain Book                                  |
| `npm run ci`            | The quality gate: all of the above in order                     |

## Project Structure

```
projects/platform/   @meridian/* platform libraries: core, ui, actions, windows, shell, nodes,
                     explorer, dialogs, progress, output, notifications, resources, options,
                     plugins, testing
projects/crm/        @crm/* CRM modules: model, data-memory, data-rest, explorer, editor,
                     navigator, actions, branding; app (the host); plugin-reports (the remote)
e2e/                 Playwright tests
docs/adr/            Architecture decisions
docs/guide/          Developer guide, keyboard, security, tour
docs/brain-book/     The Meridian Brain Book, an illustrated guide to building apps
projects/mission/    @mc/* Meridian Mission Control, a satellite operations console (in progress);
                     plugin-debris (its remote plugin)
tools/               Build, CI, boundary check, plugin server, static server
```

## Documentation

- [Developer guide](docs/guide/README.md)
- [Guided tour of CRM Studio](docs/guide/tour.md)
- [NetBeans-to-Meridian mapping](docs/guide/netbeans-mapping.md)
- [Writing a plugin](docs/guide/writing-a-plugin.md)
- [Keyboard](docs/guide/keyboard.md)
- [Plugin security](docs/guide/security.md)
- [Architecture decisions](docs/adr/)
- [The plan for Mission Control](docs/mission-control/00-plan.md)
- [Conventions for contributors](CLAUDE.md)

## Licence

[MIT](LICENSE)

---

Built by [Pankaj Tiwari](https://github.com/accessallow) · [Portfolio](https://accessallow.github.io)
