# Meridian Platform

A modular application framework for large, desktop-class Angular applications. It follows the
architecture of the Apache NetBeans Platform: strict modules, Lookup, a declarative contribution tree,
selection as context, capability-based objects, and a complete application shell. **Meridian CRM
Studio** is the sample application built on it.

> **Status:** Phases 0–3 are complete: the core runtime, actions and key bindings, the shell (menu bar, toolbars, status bar, Quick Search, command palette) and the docking window system. See [PROGRESS.md](PROGRESS.md).

## Requirements

- Node.js 24 or later, npm 10

## Getting started

```bash
npm install
npm run e2e:install   # once: installs the Playwright Chromium browser
npm start             # serves CRM Studio at http://localhost:4200
```

## Commands

| Command                 | Description                             |
| ----------------------- | --------------------------------------- |
| `npm start`             | Serve the CRM Studio host app           |
| `npm test`              | Unit tests (Vitest) for all projects    |
| `npm run test:coverage` | Unit tests with coverage                |
| `npm run e2e`           | End-to-end tests (Playwright)           |
| `npm run lint`          | ESLint                                  |
| `npm run typecheck`     | TypeScript type-check of all projects   |
| `npm run boundaries`    | Module boundary check                   |
| `npm run build`         | Package all libraries and build the app |
| `npm run ci`            | Every check above, as CI runs them      |

## Documentation

- [CLAUDE.md](CLAUDE.md): conventions, adding a module, testing rules
- [docs/adr/](docs/adr/): architecture decision records
- [docs/spec/](docs/spec/): the specification and the NetBeans Platform analysis
- [docs/guide/keyboard.md](docs/guide/keyboard.md): shortcuts, key bindings and browser-reserved keys
- `docs/guide/`: the rest of the developer guide (Phase 10)
