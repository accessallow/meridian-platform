# Getting started

This guide takes you from a clone to a running workbench, and explains what you are looking at.

## Install and run

```bash
npm install
npm run e2e:install   # once, for the Playwright tests
npm start             # plugin server on :4311, CRM Studio on :4200
```

Open <http://localhost:4200>. The [guided tour](tour.md) walks through every feature of CRM
Studio.

## What an application is

A Meridian application is a list of **modules** handed to `bootstrapMeridian`:

```ts
// main.ts (simplified; CRM Studio also sets up Native Federation first)
import { bootstrapMeridian } from '@meridian/shell';
import { explorerModule } from '@meridian/explorer';
import { nodesModule } from '@meridian/nodes';
import { myModule } from './my-module';

bootstrapMeridian({
  branding: { applicationName: 'My Workbench' },
  modules: [nodesModule, explorerModule, myModule],
});
```

The shell always installs the core platform: `core`, `ui`, `actions`, `windows`, `dialogs`,
`progress`, `notifications` and `shell`. You add the optional libraries you use and your own
modules.

At startup the platform:

1. shows the branded splash screen;
2. loads the user's settings from storage;
3. resolves the modules (dependencies, versions, enabled state) and activates them in order;
4. runs startup tasks (for example reloading installed plugins);
5. restores the window layout and shows the workbench.

## The pieces you will use

| You want to…                                  | Use                                                 | Guide                                       |
| --------------------------------------------- | --------------------------------------------------- | ------------------------------------------- |
| Package a feature                             | `defineModule()`                                    | [Your first module](first-module.md)        |
| Share a service or object between modules     | Lookup (`capability()`, `lookupSignal()`)           | [Lookup in depth](lookup.md)                |
| Add a window                                  | `registerViews()`, `ViewContext`                    | [The window system](window-system.md)       |
| Show data as a tree or table, edit properties | `Node`, `ChildFactory`, `TreeView`, `PropertySheet` | [Nodes and explorer](nodes-and-explorer.md) |
| Add menu items, toolbar buttons, shortcuts    | `defineAction()`, `registerActions()`               | [Actions](actions.md)                       |
| Ship code that users install later            | A Native Federation remote and a catalogue          | [Writing a plugin](writing-a-plugin.md)     |
| Make it your product                          | `Branding`                                          | [Branding](branding.md)                     |
| Translate NetBeans experience                 |                                                     | [NetBeans → Meridian](netbeans-mapping.md)  |

## Working in this repository

- `npm run ci` is the quality gate: format, lint, typecheck, boundary check, unit tests with
  coverage, build and end-to-end tests.
- `CLAUDE.md` lists the conventions every change follows; `docs/adr/` records why the platform
  is built the way it is.
- A library may import another only by package name, and only if its `package.json` declares it
  (ADR 003). `npm run boundaries` enforces this.
