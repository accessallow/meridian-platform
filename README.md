# Meridian Platform

A modular application framework for large, desktop-class Angular applications. It follows the
architecture of the Apache NetBeans Platform: strict modules, Lookup, a declarative contribution
tree, selection as context, capability-based objects, and a complete application shell.

**Meridian CRM Studio** is the sample application built on it: customers, orders and products in
a workbench with explorers, documents, a Navigator, wizards, an Output window, and a plugin
installed at runtime.

> **Status:** all phases (0–10) are complete; see [PROGRESS.md](PROGRESS.md). For a walk
> through every feature, follow the [guided tour](docs/guide/tour.md); to build on the platform,
> start with the [developer guide](docs/guide/README.md).

## Requirements

- Node.js 24 or later, npm 10

## Getting started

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
| `npm run ci`            | The quality gate: all of the above in order                     |

## Layout

```
projects/platform/   @meridian/* platform libraries: core, ui, actions, windows, shell, nodes,
                     explorer, dialogs, progress, output, notifications, resources, options,
                     plugins, testing
projects/crm/        @crm/* CRM modules: model, data-memory, data-rest, explorer, editor,
                     navigator, actions, branding; app (the host); plugin-reports (the remote)
e2e/                 Playwright tests
docs/adr/            Architecture decisions
docs/guide/          Developer guide, keyboard, security, tour
tools/               Build, CI, boundary check, plugin server
```

## Documentation

- [Developer guide](docs/guide/README.md)
- [Guided tour of CRM Studio](docs/guide/tour.md)
- [Keyboard](docs/guide/keyboard.md)
- [Plugin security](docs/guide/security.md)
- [Architecture decisions](docs/adr/)
- [Conventions for contributors](CLAUDE.md)
