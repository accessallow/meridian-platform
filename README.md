# Meridian Platform

A modular, NetBeans-Platform-style application framework for building large, desktop-class Angular applications.

[![CI](https://github.com/accessallow/meridian-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/accessallow/meridian-platform/actions/workflows/ci.yml)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7.8-B7178C?logo=reactivex&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-1.64-2EAD33?logo=playwright&logoColor=white)

**[Website](https://accessallow.github.io/meridian-platform/)** ·
**[Live demo: Mission Control](https://accessallow.github.io/meridian-platform/demo/)** ·
[Developer guide](docs/guide/README.md) · [Architecture decisions](docs/adr/)

[![Meridian Mission Control: a globe with six satellites, the fleet, telemetry and charts in docked windows](site/media/console-dark.jpg)](https://accessallow.github.io/meridian-platform/demo/)

## Overview

Meridian brings the architecture of the Apache NetBeans Platform to the browser: strict modules,
Lookup, a declarative contribution tree, selection as context, capability-based objects, and a
complete application shell with docking windows, explorers, editors and runtime plugins.

Two applications are built on it, and neither knows the other:

- **Meridian Mission Control**, the showcase: a satellite operations console. The fleet and its faults are
  invented; the orbits are computed for real. It has a globe, telemetry, alarms, passes over ground
  stations, and procedures that run on operating screens. A plugin installs into the running
  console. It is a set of static files, so the
  [demo](https://accessallow.github.io/meridian-platform/demo/) runs without a server.
- **Meridian CRM Studio**, the sample to learn from: customers, orders and products in a workbench with
  explorers, documents, a Navigator, wizards and an Output window. The
  [guided tour](docs/guide/tour.md) walks through every feature.

> **Status:** all phases (0–10) of the platform are complete; see [PROGRESS.md](PROGRESS.md) and
> [Mission Control's progress](docs/mission-control/progress.md). To build on the platform, start with the
> [developer guide](docs/guide/README.md).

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
  `crm.reports` and `mc.debris` plugins are built separately and installed at runtime.
- **Quality gate** – strict TypeScript, ESLint with zero warnings, an enforced module boundary
  check, Vitest unit tests with coverage thresholds, Playwright end-to-end and axe accessibility
  checks, all run by `npm run ci` and a GitHub Actions workflow.
- **Documented decisions** – 41 Architecture Decision Records and a developer guide.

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
    subgraph Mission["Mission Control"]
        MC["@mc/* modules<br/>model · orbit · simulation · fleet · globe · telemetry · alarms · passes · procedures · screens"]
    end
    subgraph App["CRM Studio"]
        CRM["@crm/* modules<br/>model · data-memory · data-rest · explorer · editor · navigator · actions · branding"]
    end
    Debris["mc.debris plugin<br/>(remote, Native Federation)"] -. installed at runtime .-> Mission
    Plugin["crm.reports plugin<br/>(remote, Native Federation)"] -. installed at runtime .-> App
    subgraph Platform["@meridian/* platform libraries"]
        Shell["shell · windows · actions"]
        UI["explorer · nodes · dialogs · progress · output · notifications · resources · options · plugins"]
        Core["core: Lookup · modules · registry · lifecycle · storage · i18n"]
        Shell --> UI --> Core
    end
    Mission --> Platform
    App --> Platform
```

## Requirements

- Node.js 24 or later, npm 10

## Getting Started

```bash
npm install
npm run e2e:install   # once: installs the Playwright Chromium browser
npm run start:mission # Mission Control at http://localhost:4330
npm start             # the plugin server (port 4311) and CRM Studio at http://localhost:4200
```

`npm start` builds the remote `crm.reports` plugin on first run, serves it with its catalogue on
port 4311, and starts the CRM Studio dev server on port 4200. Mission Control's plugin is part of its
production build: `npm run site:mission -- --build` serves that at `http://localhost:4331/demo/`.

## Commands

| Command                 | Description                                                     |
| ----------------------- | --------------------------------------------------------------- |
| `npm start`             | The plugin server and the CRM Studio dev server together        |
| `npm run start:mission` | The Mission Control dev server (port 4330)                      |
| `npm run site:mission`  | Mission Control's production build, with its plugin (port 4331) |
| `npm run site:serve`    | The website with the demo in it (port 4332)                     |
| `npm run plugins`       | Only the plugin server (`--build` rebuilds the plugins)         |
| `npm test`              | Unit tests (Vitest) for every project                           |
| `npm run test:coverage` | Unit tests with coverage and thresholds                         |
| `npm run e2e`           | End-to-end tests (Playwright); starts both servers              |
| `npm run lint`          | ESLint (zero warnings)                                          |
| `npm run format`        | Prettier                                                        |
| `npm run typecheck`     | TypeScript over every project                                   |
| `npm run boundaries`    | The module boundary check                                       |
| `npm run build`         | Libraries in dependency order, then the apps and their plugins  |
| `npm run book`          | Builds the Meridian Brain Book                                  |
| `npm run ci`            | The quality gate: all of the above in order                     |

## Project Structure

```
projects/platform/   @meridian/* platform libraries: core, ui, actions, windows, shell, nodes,
                     explorer, dialogs, progress, output, notifications, resources, options,
                     plugins, testing
projects/crm/        @crm/* CRM modules: model, data-memory, data-rest, explorer, editor,
                     navigator, actions, branding; app (the host); plugin-reports (the remote)
projects/mission/    @mc/* Mission Control modules: model, orbit, simulation, fleet, globe, telemetry,
                     alarms, passes, procedures, screens, branding; app; plugin-debris (the remote)
site/                The website, published to GitHub Pages with the demo in it
e2e/                 Playwright tests
docs/adr/            Architecture decisions
docs/guide/          Developer guide, keyboard, security, tour
docs/brain-book/     The Meridian Brain Book, an illustrated guide to building apps
tools/               Build, CI, boundary check, plugin server, static server, website
```

## Documentation

- [Developer guide](docs/guide/README.md)
- [Guided tour of CRM Studio](docs/guide/tour.md)
- [NetBeans-to-Meridian mapping](docs/guide/netbeans-mapping.md)
- [Writing a plugin](docs/guide/writing-a-plugin.md)
- [Keyboard](docs/guide/keyboard.md)
- [Plugin security](docs/guide/security.md)
- [Architecture decisions](docs/adr/)
- [Mission Control: the plan](docs/mission-control/00-plan.md), [the showcase](docs/mission-control/01-showcase.md) and [progress](docs/mission-control/progress.md)
- [Conventions for contributors](CLAUDE.md)

## Licence

[MIT](LICENSE)

---

Built by [Pankaj Tiwari](https://github.com/accessallow) · [Portfolio](https://accessallow.github.io)
