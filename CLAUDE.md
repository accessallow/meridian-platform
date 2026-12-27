# CLAUDE.md: working on Meridian Platform

Meridian Platform is a NetBeans-Platform-style modular application framework for Angular. Meridian CRM
Studio is the sample app built on it. Meridian Mission Control, a satellite operations console, is the
showcase app (in progress: `docs/mission-control/`).

- **Specification:** `docs/spec/02-claude-code-prompt.md` is authoritative. Background is in
  `docs/spec/01-netbeans-platform-analysis.md`.
- **Status:** `PROGRESS.md`. Read it first and update it at the end of every phase.
- **Decisions:** `docs/adr/`. Read the ADRs for an area before changing it. Record every new design
  decision as an ADR (ADR 001).

## Commands

| Command                             | What it does                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm start`                         | The plugin server (port 4311) and the CRM Studio dev server (port 4200) together                                                           |
| `npm run plugins`                   | Only the plugin server: built remote plugins and `/catalog.json` with integrity hashes (`--build` rebuilds)                                |
| `npm test`                          | Unit tests (Vitest) for every project. Use `npx ng test @meridian/core --no-watch` for one project.                                        |
| `npm run test:coverage`             | Unit tests with v8 coverage, written to `coverage/`                                                                                        |
| `npm run lint`                      | ESLint, zero warnings allowed (`npm run lint:fix` to autofix)                                                                              |
| `npm run format` / `format:check`   | Prettier                                                                                                                                   |
| `npm run typecheck`                 | `tsc --noEmit` for every project tsconfig and `e2e/`                                                                                       |
| `npm run book` / `book:check`       | Builds the Brain Book (`docs/brain-book/index.html`) / fails if it is out of date with `src/` or the CRM code it quotes                    |
| `npm run adr-atlas` / `guide-atlas` | Builds the Decision Atlas / the Field Guide (`docs/adr-atlas/`, `docs/guide-atlas/`). `:check` fails if one is out of date with its `src/` |
| `npm run boundaries`                | Module boundary check (ADR 003)                                                                                                            |
| `npm run boundaries:selftest`       | Proves every boundary rule still fires                                                                                                     |
| `npm run build`                     | Packages all libraries in dependency order, then builds the app. Pass names to build only some: `npm run build -- @meridian/core`.         |
| `npm run start:mission`             | The Mission Control dev server (port 4330)                                                                                                 |
| `npm run site:mission`              | Mission Control's production build at `http://localhost:4331/demo/`, as a static host serves it (`-- --build` rebuilds)                    |
| `npm run site` / `site:serve`       | Puts the website together in `dist/site` / serves it on port 4332 (`site/`, `docs/mission-control/01-showcase.md`)                         |
| `npm run e2e`                       | Playwright against the dev server on port 4310 (first run `npm run e2e:install`)                                                           |
| `npm run ci`                        | **The quality gate.** Everything above, in order.                                                                                          |

## Layout

```
projects/platform/<name>/   @meridian/<name>  platform libraries (core, ui, actions, windows, ...)
projects/crm/app/           @crm/studio       host app (Angular project "crm-studio")
projects/crm/<name>/        @crm/<name>       CRM modules: model, data-memory, data-rest, explorer, editor,
                                              navigator, actions, branding (ADR 015)
projects/crm/plugin-reports/ @crm/plugin-reports the crm.reports remote plugin (Angular project plugin-reports)
projects/mission/<name>/    @mc/<name>        Mission Control (ADR 030): model, orbit (plain functions), simulation,
                                              fleet, globe, telemetry, alarms, passes, procedures, screens,
                                              branding, app
                                              (@mc/studio, Angular project mission-control)
projects/mission/plugin-debris/ @mc/debris    the mc.debris remote plugin (Angular project plugin-debris)
e2e/                        Playwright tests (e2e/mission: against its production build)
tools/                      workspace scripts (.mjs, node:test self-tests)
docs/adr/  docs/guide/  docs/spec/
```

Every project has its own `package.json`. Its workspace dependencies are the **only** packages it may
import (ADR 003).

## Rules that CI enforces

- **Boundaries.**
  - Import another project only by package name (`@meridian/core`), which resolves to its
    `src/public-api.ts`. No deep imports and no relative paths into another project.
  - The imported package must be declared in your `package.json`. Use `peerDependencies` for libraries
    and `devDependencies` for spec-only use.
  - Platform code never imports CRM or Mission Control code, and those two never import each other.
  - Only spec files import `@meridian/testing`.
  - No import cycles.
- **Angular (ADR 006).**
  - Standalone only and no NgModules.
  - Zoneless. Never add zone.js.
  - OnPush is the default. Do not write `changeDetection`, and never opt out.
  - Signals for state, with `input()`, `output()` and `model()` rather than decorators.
  - `inject()` rather than constructor injection.
  - `@if`, `@for` and `@switch` control flow.
  - Selector prefixes: `mp` for platform code, `crm` for CRM code, `mc` for
    Mission Control.
- **TypeScript.**
  - Strict, with `noUncheckedIndexedAccess`.
  - No `any` unless the disable comment says why:
    `// eslint-disable-next-line @typescript-eslint/no-explicit-any -- <reason>`.
  - Every `eslint-disable` needs a `-- reason`.
- **Persistence.** Never use `localStorage`, `sessionStorage` or `indexedDB` directly. Use
  `StorageService` from `@meridian/core`. Only `projects/platform/core/src/lib/storage/` may touch
  browser storage.
- **Format.** Prettier (single quotes, 100 columns). Run `npm run format` before committing.

## Rules that review enforces

- Public APIs are small, exported only from `public-api.ts`, and documented with TSDoc. Mark unstable
  APIs `@experimental`.
- Every contribution is lazy. A view's or action's code is behind an `import()` factory and is not
  loaded until it is needed.
- No direct DOM manipulation outside directives.
- CRM modules talk to each other only through `crm.model` capabilities, Lookup and the contribution
  registry.
- Translate NetBeans _concepts_, not Swing APIs. Prefer typed descriptors to XML, signals to listeners,
  and composition to inheritance.
- Keep the look restrained and dense, like a desktop IDE: keyboard-first, visible focus rings, light and
  dark themes. Meet WCAG 2.2 AA.

## Adding a platform library

1. `npx ng generate library @meridian/<name> --project-root=projects/platform/<name> --prefix=mp --skip-install`
2. Delete the generated sample component and spec. Write `src/public-api.ts`.
3. `projects/platform/<name>/package.json`: set `"version": "0.1.0"` and `"private": true`, add a
   `description`, use `~22.2.0` Angular peers, and list each `@meridian/*` dependency in
   `peerDependencies` (`^0.1.0`).
4. Replace `tsconfig.lib.prod.json` with
   `{ "extends": ["./tsconfig.lib.json", "../../../tsconfig.lib.prod.json"] }`.
5. The CLI points the root `tsconfig.json` path at `dist`. Change it to
   `"@meridian/<name>": ["./projects/platform/<name>/src/public-api.ts"]`. Add
   `"@meridian/<name>": ["./dist/meridian/<name>"]` to the root `tsconfig.lib.prod.json`.
6. In `angular.json`, make the library's `build` target match the others. Keep both the `production`
   (default) and `development` configurations, because the unit-test builder reads `development`.
7. Write `src/lib/<name>-module.ts` exporting `<name>Module = defineModule({ id: 'meridian.<name>', … })`.
   Its `version` and `dependencies` must equal `package.json` (`'meridian.core': '^0.1.0'` for each
   `@meridian/core` peer). Export it from `public-api.ts`.
8. Write `src/lib/<name>-module.spec.ts`, which calls
   `expectDescriptorMatchesPackage(<name>Module, packageJson)` (with
   `import packageJson from '../../package.json'`). Add `"@meridian/testing": "^0.1.0"` to
   `devDependencies`.
9. Run `npm install` to link the workspace, then `npm run ci`.
10. If the library changes the layering, update the table in ADR 003 or write a new ADR.

## Writing a module (core concepts, ADR 007)

```ts
export const Openable = capability<Openable>('meridian.Openable'); // interface key, interned by name

export const myModule = defineModule({
  id: 'com.acme.thing',
  displayName: msg('com.acme.thing.name'), // or a literal string
  version: '1.0.0',
  dependencies: { 'meridian.core': '^0.1.0' }, // must match package.json
  services: [{ id: 'com.acme.thing.repo', token: Repo, useClass: MemoryRepo, position: 100 }],
  layer: {
    'Menu/File': [
      {
        id: 'export',
        position: 300,
        attrs: { label: 'Export' },
        instance: () => import('./export').then((m) => m.ExportAction),
      },
    ],
  },
  messages: { en: () => import('./i18n/en.json') },
  activate: (ctx) => ctx.logger.info('ready'), // runs in the module's injection context
});
```

- **Lookup across modules, DI inside a module.**
  - Consumers query `DefaultLookup` (`lookupSignal(Repo)` for live values, `injectLookup(Repo)` for a
    snapshot).
  - A module's own classes use its `providers` and `inject()`.
- **Everything is a signal.** Reading a lookup, a registry folder (`registry.folder('Menu/File').entries()`),
  a preference or `i18n.text(ref)` inside a `computed` or template tracks it.
- **An entry belongs to the module that contributed its `instance`** (ADR 034): it is created in that
  module's injector. Another module may override its attributes and position.
- **Contributions are lazy.** Keep `attrs` plain data and put every `import()` inside `instance`.
- **Persistence** goes through `StorageService` (`get` returns `unknown`, so validate it) or
  `ctx.preferences.get(key, default)`.

## Writing views (ADR 009)

```ts
layer: registerViews({
  id: 'crm.customersExplorer',
  component: () => import('./customers-explorer').then((m) => m.CustomersExplorer),
  mode: 'explorer', // editor | explorer | navigator | properties | output, or a module's own mode
  displayName: msg('crm.customers'),
  icon: 'users',
  openAtStartup: true,
  persistence: 'always', // always | onlyOpened (default) | never
  // singleton: false for documents; open with windows.open(id, { key, input })
});
```

- In the component, `inject(ViewContext)` gives `displayName`, `dirty`, `lookupContent`/`setLookup`,
  `actionMap`, `undoRedo`, `activatedNodes`, `requestActive()` and `close()`.
- Implement the optional `ViewLifecycle` methods (`canClose`, `serializeState`/`restoreState`,
  `onViewShowing`…) on the component class.
- A view component is created on first show and lives until the view closes. Its element moves
  between modes, so do not keep DOM references across moves.
- The layout keeps each tab's title, tooltip and icon, so a restored view shows them before its
  component exists. `windows.savedState(instanceId)` reads an unshown view's state (ADR 028).
- Tests need `provideMeridianWindows()` and `windowsModule` (plus `actionsModule`), then
  `await windows.restore()`. Render `Workspace` to get components created.

## Writing actions (ADR 008)

```ts
export const deleteCustomer = defineAction<Customer>({
  id: 'crm.customer.delete',
  category: 'Edit',
  displayName: msg('crm.customer.delete'), // '&Delete': & marks the mnemonic
  icon: 'delete',
  context: { key: Customer, cardinality: 'many' }, // enabled while ≥1 Customer is selected
  keybinding: 'Delete',
  references: [{ path: 'Menu/Edit', position: 330 }, { path: 'Loaders/text/x-customer/Actions' }],
  perform: async (customers, env) => (await import('./delete')).deleteCustomers(customers, env),
});
// In the module descriptor: layer: mergeLayers(registerActions(deleteCustomer), { … })
```

- **Callback actions** (Copy, Delete, Save…): a view handles them by putting an `ActionMap` in its
  lookup and calling `map.set(CallbackKeys.delete, { perform, enabled })`. Application-wide handlers
  go in `GlobalActionMap`.
- **Predicates** (`enabledWhen`, `checked`, `menuItems`) must read signals to stay live. They run in
  the module's injection context.
- **Dynamic menu content** uses `menuItems()`, not presenter components. CDK menus only
  keyboard-navigate items declared in their own template.
- **Key bindings and reserved browser shortcuts:** see `docs/guide/keyboard.md`. Never bind
  `Ctrl+N/T/W`.
- **Menu folders:** `Menu/<Name>` (top level: a `submenu()` entry in `Menu`), `Toolbars/<Name>`
  (plus a `submenu()` entry in `Toolbars`), `Shortcuts`, `Keymaps/<profile>`, `QuickSearch`,
  `StatusBar/Left|Right` (component instances), `Icons`.

## Writing nodes and explorer views (ADR 010)

```ts
class CustomerNode extends BeanNode<Customer> {
  // or new Node({ displayName, icon, children, actions })
  constructor(c: Customer) {
    super(
      c,
      { nameKey: 'name', token: CustomerToken, properties: [{ key: 'name', displayName: 'Name' }] },
      {
        actions: ['crm.customer.open', null, `meridian.${CallbackKeys.delete}`],
        preferredAction: 'crm.customer.open',
      },
    );
  }
  override canDestroy = () => true;
}
const children = Children.create(new CustomerKeys(), { async: true }); // ChildFactory: createKeys(signal) + createNode(key)

@Component({
  providers: [ExplorerManager], // descendant explorer views share it
  imports: [TreeView, PropertySheet],
  template: `<mp-tree-view label="Customers" /> <mp-property-sheet />`,
})
export class CustomersExplorer {
  constructor() {
    inject(ExplorerManager).setRootContext(root);
  }
}
```

- Inside a view, the manager's selection becomes the view's activated nodes (and so the global
  context), and Delete, Rename, Copy, Cut, Paste, Refresh and Select All work with no code.
- Every context menu ends with the standard actions the node's capabilities allow (Cut, Copy,
  Paste, Delete, Rename, Refresh, Properties; ADR 017). List only domain actions in `actions`,
  through a folder per object type such as `Crm/Order/Actions`. `Node.refresh()` (or the
  `refresh` option) is what Refresh runs.
- Children load only when `load()` is called (views do it on expand). Never call `load()` from a
  `computed`.
- Tree and outline views inside a window-system view save their expanded nodes (by name path)
  with the layout through `ViewContext.persistPart` (ADR 019). Two trees in one view need
  different `stateKey`s.
- Node presentation is signals. Change `node.displayName.set(…)` rather than rebuilding nodes.
  A `ChildFactory` refresh reuses nodes by `keyId`.
- Property editors are components with `context = input.required<PropertyEditorContext<T>>()`,
  registered with `propertyEditors({ type: () => import(…) })`. Navigator panels use
  `navigatorPanels({ contextType: 'crm.Customer', … })` and get `context` (the objects).
- Apps install `nodesModule` and `explorerModule` themselves; the shell does not.
- Tests: `createTestPlatform({ modules: [coreModule, uiModule, actionsModule, nodesModule, windowsModule, dialogsModule, explorerModule], providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()] })`.
  jsdom has no `DragEvent` or `DataTransfer`: dispatch an `Event` and define `dataTransfer` and
  `ctrlKey` on it.

## Dialogs, wizards, progress, output and notifications (ADR 011)

```ts
const displayer = inject(DialogDisplayer); // all four services are providedIn: 'root'
const answer = await displayer.notify(
  new NotifyDescriptor.Confirmation('Delete "Acme"?', { optionType: 'yesNo' }),
); // 'yes' | 'no' | 'closed' (Escape) …
const name = signal('');
const wizard = new WizardDescriptor({
  title: 'New Customer',
  panels: () => [{ id: 'name', title: 'Name', component: () => import('./name').then((m) => m.NamePanel),
                   inputs: { name }, validate: () => (name() ? null : 'Enter a name.') }],
  finish: async (progress) => { progress.report('Saving…', 0.5); return save(name(), progress.signal); },
});
layer: registerTemplates({ id: 'crm.customer', category: 'crm', displayName: 'Customer',
  wizard: () => import('./new-customer').then((m) => m.newCustomerWizard) }), // + templateCategory()
await inject(ProgressService).run('Export', (handle) => …, { cancellable: true, units: n });
const io = inject(IOProvider).getIO('Export'); io.select(); io.out.println('Open', () => open());
inject(NotificationService).notify({ title: 'Done', category: 'success', actions: [...] });
```

- Dialog and wizard buttons press on `Alt` and the letter after `&` in their label (`'&Retry'`).
  For buttons in a dialog of your own, use `mpMnemonic` with `<mp-mnemonic-label>` and put
  `DialogMnemonics` on the dialog (ADR 020).
- Wizard data lives in your signals; pass them to panels as `inputs`. The panel list is a
  function, so reading signals in it branches. Panels are matched by `id`.
- Registered wizard and template factories run in the contributing module's injection context
  and may `inject()`.
- A `DialogDescriptor` component injects `DialogDescriptor` to set `valid` and the notification
  line. `accept` throwing keeps the dialog open.
- `runInWorker(fn, args)` sends `fn` as source text: it must not close over anything.
- Cancellation is an `AbortError` (`isAbortError(error)`). Check it before reporting a failure.
- The notification centre keeps its history across reloads, without actions (ADR 020).
- Uncaught errors become "Unexpected exception" notifications through a log sink on
  `ERRORS_LOG_SOURCE`. Do not call the notifications API from error handlers.
- Apps install `outputModule` themselves (the Output window). The shell installs dialogs,
  progress and notifications.
- Tests: dialogs render in the CDK overlay container on `document.body`. Poll with
  `setTimeout` plus `TestBed.tick()` until they appear, and close leftovers with
  `DialogDisplayer.closeAll()`. Explorer tests need `dialogsModule`, and Delete now asks first
  (`manager.confirmDelete.set(false)` skips it). jsdom has no layout, so CDK's
  `InteractivityChecker` finds nothing focusable; `focusFirstField` is used instead.

## Resources, DataObjects and MultiView (ADR 012)

```ts
layer: mergeLayers(
  registerMimeTypes({
    mimeType: 'text/x-customer+json',
    suffixes: ['.customer.json'],
    icon: 'users',
  }),
  registerDataObjectFactory('text/x-customer+json', () =>
    import('./customer-data').then((m) => (r: ResourceObject) => new CustomerDataObject(r)),
  ),
  registerMultiViewElements({
    id: 'form',
    mimeType: 'text/x-customer+json',
    displayName: 'Form',
    position: 100,
    component: () => import('./customer-form').then((m) => m.CustomerForm),
  }),
);
// In an element: const ctx = inject(MultiViewElementContext);
// ctx.dataObject.text(), ctx.dataObject.setText(t), ctx.undoRedo.addEdit(edit), ctx.toolbar.set([...])
const data = await inject(DataObjects).findPath('/notes/todo.txt');
await data?.open();
```

- One `ResourceObject` per path (compare with `===`). One `DataObject` per resource, shared by
  every element of its editor. Create DataObjects in an injection context (factories are).
- `data.open({ element: 'form' })` opens a file on one of its elements (ADR 038).
- Factories and elements apply along the MIME chain (`text/x-a+json` → `application/json` →
  `text/plain`), so text types get the built-in Source element.
- `Savable` is in a DataObject's lookup only while it is modified. Save and Save All, the close
  prompt and the exit prompt come from `SavableRegistry`.
- A DataObject is unmodified whenever its text equals the last loaded or saved text, so Undo
  back to it clears the modified marker. Document editors restore from their saved path, not
  their key, so layouts survive renames (ADR 021).
- Syntax colours come from tokenizers registered per MIME type with `registerHighlighters`
  (`Editors/<mime>/Highlighting`), found along the MIME chain. Colours are `--mp-color-syntax-*`
  tokens (ADR 025).
- Record undo edits with `UndoRedoManager.addEdit`. Applying an undo through the code that
  records edits is safe: edits are ignored while undoing.
- Tests: provide `{ provide: RESOURCE_PROVIDER, useValue: new MemoryResourceProvider({...}) }`
  and install `resourcesModule` with its dependencies (`dialogsModule`, `explorerModule`…).
- Do not write TypeScript string literals with `\n` escapes through a shell heredoc. The escapes
  arrive as real newlines; use the Write or Edit tool.

## Options, theming and branding (ADR 013)

```ts
layer: mergeLayers(
  registerOptionsCategories({
    id: 'crm',
    displayName: 'CRM',
    icon: 'users',
    keywords: ['customer'],
  }),
  registerOptionsPanels({
    id: 'reports',
    category: 'crm',
    displayName: 'Reports',
    keywords: ['chart'],
    component: () => import('./reports-options').then((m) => m.ReportsOptions),
  }),
);
// The panel component implements OptionsPanel: load(), isChanged(), isValid(), apply(), cancel().
// Keep edits in signals and compare them with the saved values in isChanged().
```

- Preferences: `inject(PreferencesService).forModule('my.module').get('key', defaultValue)` is a
  signal with `set()` and `reset()`. `isChanged()`/`isValid()` must read signals only, or the
  dialog's buttons go stale.
- Appearance lives in `ThemeService` (`@meridian/ui`). Token values live in `tokens.ts`. Change
  colours there, never in component CSS, and keep `checkContrast()` passing.
- Borders: `--mp-color-control-border` for anything a user operates (fields, selects, buttons;
  3:1), `--mp-color-border` for dividers and frames (ADR 018).
- Check boxes and radio buttons are styled globally from the tokens (ADR 028). Do not restyle
  them in components.
- Text fields, selects and textareas are `box-sizing: border-box` globally (ADR 029), so
  `min-block-size: var(--mp-control-height)` is a field's whole height, whatever its type.
- Applications brand through the `Branding` object (`bootstrapMeridian({ branding })`):
  messages, icons, tokens, favicon, splash image, version and tagline. Never edit platform
  strings for an application.

## Plugins and Native Federation (ADR 014)

- CRM Studio is a Native Federation host and `plugin-reports` a remote. Their configuration is in
  `federation.config.mjs`: every npm package and every `@meridian/*` mapping is a shared
  singleton. `build`/`serve` use the federation builder; the plain Angular targets are `esbuild`
  and `serve-original`.
- A plugin exposes `./plugin`, whose `plugin` export is a `defineModule()` descriptor. The
  catalogue entry's id, version and dependencies must match it.
- Never call the module-level `loadRemoteModule` from platform code: shared bundles have their
  own copy of it. The app passes the `initFederation()` result to
  `new FederationPluginLoader(federationImporter(federation))` (see `projects/crm/app/src/main.ts`).
- Work that must finish after activation and before the layout restore is a `StartupTask`
  service. Never enable modules from `activate`.
- Unit tests provide a fake `PLUGIN_LOADER` and `CATALOGUE_FETCH`. The e2e test installs the
  real remote from the plugin server, which Playwright starts.
- Security model: `docs/guide/security.md`.

## CRM modules (ADR 015)

- CRM modules depend only on platform libraries and `@crm/model`. They talk through its
  capabilities (`CustomerRepository`, `CustomerOpener`, `Customer`), Lookup and registry folders
  such as `Crm/Customer/Actions`.
- Package names use hyphens, module ids use dots: `@crm/data-memory` is `crm.data.memory`.
- Read the repository with `lookupSignal(CustomerRepository)`, never by injecting a class, so
  views follow when another module supersedes it.

## Mission Control (ADR 030–041)

- Its modules depend only on platform libraries, `@mc/model` and `@mc/orbit`, and meet through
  capabilities, Lookup and registry folders such as `Mission/Satellite/Actions`.
- Read the time from `MissionClock`, never from `Date`. Use `time()` for figures, `now()` for animation.
- Read the satellite in question from `MissionFocus`. A view that is not an explorer publishes
  `focus.node()` as its `activatedNodes`, at once rather than in an effect.
- `three` and `satellite.js` are bundled in lazy chunks, not shared. Import them only in `@mc/globe`
  and `@mc/orbit`. `land-data.ts` is generated by `tools/mission/build-land.mjs`.
- Read health data from `TelemetrySource` and alarms from `AlarmLog`. The simulation runs in fixed
  2-second steps of mission time and must give the same samples however the clock ticks: no
  `Math.random()`, no `Date`.
- Read passes and bookings from `PassPlan`. Send commands only through `CommandLink`, which refuses
  them when no station is in contact, and write them to the Command Log.
- A procedure is its text: an editor changes lines of it and never keeps a model of its own. A new
  kind of step belongs in `procedure.ts` (parser), the runner, the highlighter and ADR 035.
- The Flow view draws the satellite from `plant.ts`: describe equipment there, as data. What moves in it
  must be what happens (ADR 038).
- An operating screen is a component with `satellite = input.required<Satellite>()`, registered with
  `registerScreens` from `@mc/model`. A procedure asks for it with the line `screen <id>`. Build it from
  the kit in `@mc/screens`, and read telemetry and `SatelliteSystems`, never the simulation (ADR 040).
- A new command or detail of the satellites belongs in one of the systems behind `CraftSystems`. A new
  situation to practise is an entry in `EXERCISES`: the shift stays quiet until the operator starts it.
- Several procedures run at the same time, one on each satellite. Ask `RunDesk` which run an editor shows
  and which satellite is next, and `Procedures.runs` for all of them. Nothing may block the window for
  the sake of one satellite (ADR 041).
- On the globe, what is in space belongs in `GlobeScene` (WebGL), and marks and names in `GlobeMarks`
  (a flat canvas above it). Colours are `color-map-*` and `color-flow-*` tokens in `@mc/branding` (ADR 039).
  The part of the Ground Track on show is a `MapWindow`.
- Show telemetry with `formatValue`, which knows the operator's unit, and read `limits` where they are
  used: they are live, so do not copy a `TelemetryPoint`.
- The Guide (`projects/mission/app/src/app/guide/`) follows the state of the mission. When a change
  moves the fault, its alarm or its procedure, play `e2e/mission/story.spec.ts`.
- `AlarmLog` follows every `AlarmSource`: a module that finds something other than telemetry wrong
  contributes one. Its report ids must stay the same while it is about the same thing.
- Plugins are in `tools/plugins.mjs` and built with the console: use `npm run build -- mission-control`
  or `npm run site:mission -- --build`. `ng build` alone, and the dev server, have no plugins (ADR 037).
- Show a condition with its icon shape and its word, never with colour alone.

## Testing rules (ADR 005)

- Unit specs sit next to the code as `*.spec.ts` and use Vitest globals in jsdom.
- Test behaviour through public APIs. Boot real modules with `createTestPlatform({ modules })` from
  `@meridian/testing` rather than mocking the platform.
  - It uses in-memory storage, no unload guard, and silent logs recorded in `test.log.records()`.
  - Each call configures `TestBed`. To boot a second platform in one test (simulating a reload with
    shared storage), call `TestBed.resetTestingModule()` first.
- `createTestPlatform` installs only the modules you pass. Include their dependencies, starting
  with `coreModule`: a module whose dependency is missing is refused, and you will get confusing
  empty results.
  - Actions and presenters:
    `createTestPlatform({ modules: [coreModule, uiModule, actionsModule, …], providers: [provideMeridianActions({ isMac: false })] })`.
  - Shell components: configure `TestBed` with `provideMeridianShell({ storage: memoryStorage(), unloadGuard: false, logSinks: [] })`
    and run `ShellStartup.start()`.
- To capture a value assigned inside a callback, use a holder object (`const seen: { x?: T } = {}`).
  TypeScript narrows `let x: T | null = null` to `null` and does not see the callback's assignment.
- Lookup, the module resolver and the contribution registry get the most thorough tests: dynamic
  add/remove, proxy switching, signal reactivity, ordering and diagnostics. Keep `@meridian/core` at 90%
  coverage or above.
- Anything that needs real layout, focus or drag-and-drop geometry goes in a Playwright test in `e2e/`.
- Every bug fix comes with a test that fails without the fix.

## Phase workflow

1. Work only on the current phase in `PROGRESS.md`.
2. At the end of the phase, `npm run ci` must be fully green. Never start the next phase while it is
   red.
3. Update `PROGRESS.md` (check items off and note any limitations), then commit with a conventional
   message, for example `feat(core): lookup and module resolver`.

## Gotchas

- The Brain Book (`docs/brain-book/`) teaches with CRM Studio and quotes its source.
  - `<code-file src="projects/crm/…" start="…" end="…">` in `src/*.html` pulls lines from the
    file when the book is built. A `^` marker matches a line's start rather than any substring.
  - After changing quoted CRM code, run `npm run book` and commit `index.html`. `book:check` in
    CI fails until you do, and the build fails if an anchor is gone.
  - Never put `>` in a `code-file` attribute: it ends the tag early.
- The Decision Atlas (`docs/adr-atlas/`) and the Field Guide (`docs/guide-atlas/`) are illustrated
  companions to `docs/adr/` and `docs/guide/`, hand-written in `src/*.html`. When you add an ADR or
  change a guide page, update them too: a new ADR needs a row in `ADRS` in `build.mjs` and a sheet.
  Run `npm run adr-atlas` / `npm run guide-atlas` and commit `index.html`; the `:check` scripts in
  CI fail while it is out of date with `src/`.
- The `@angular/build:unit-test` builder reads a library's `build:development` configuration. Every
  library needs one.
- TypeScript 6 defaults `rootDir` to the folder of each tsconfig. The root tsconfig sets `rootDir: "."`.
  Do not remove it, or imports of sibling library sources fail with TS6059.
- TypeScript is pinned to `~6.0` (Angular 22.2 needs `<6.1`). Do not upgrade to 7.x until Angular
  supports it.
- In `tools/boundaries/check-boundaries.mjs`, the tsconfig-paths resolver resolves against the working
  directory, so the checker changes into the root directory while it runs.
- On Windows, `node --test` needs a quoted glob (`"tools/**/*.test.mjs"`), not a directory.
- Coverage thresholds are set in `angular.json` (`coverageThresholds`). Each project's coverage is
  scoped to its own `src`.
  - core, actions and ui: 90% on every metric.
  - shell: 90% statements and lines, 85% branches and functions.
  - Give each library a threshold once it has real code.
  - Thresholds apply only with `--coverage`, which `npm run ci` uses.
- Never write to a signal inside a `computed`. Logging is the exception: `LogService` writes through
  `untracked`, so logging from a `computed` is safe.
- typescript-eslint `strictTypeChecked` has two rules that pull against each other:
  `no-non-null-assertion` and `non-nullable-type-assertion-style` (prefer `!` over `as T`). Satisfy
  both by narrowing explicitly (`if (!x) return`, `flatMap`) rather than asserting.
- The CDK opens submenus on hover and toggles them on click. `ActionMenu` compensates. Do not wire
  submenu triggers by hand elsewhere; reuse `ActionMenu`.
- Use plain labels for accessible names. Labels carry `&` mnemonic markers, so use `parseMnemonic(label).text`
  for `aria-label`, `title` and tooltips.
- Bundle sizes: do not export lazily loaded contributions (Quick Search providers, view components)
  from a `public-api.ts`. The re-export pulls them into the main bundle.
- Angular destroys every view in a `ViewContainerRef` before its host directive's `ngOnDestroy`
  runs. To keep a component alive across containers, attach it to `ApplicationRef` and move its
  element, as `ViewSlot` does. In tests, check that a moved component is still rendered, not only
  that it is the same instance.
- `effect()`s run on the next change-detection pass, not synchronously. State that other code reads
  right away (such as the global context after `activate`) must be updated directly, not in an
  effect.
- `querySelector(sel) as HTMLElement` infers the element type from the `as`. The lint autofix
  rewrites it to `querySelector(sel)!`, which returns plain `Element`. In specs use a small
  `el(root, selector)` helper that throws when nothing matches.
- Unused parameters in default method bodies fail lint (`void x` does too). Prefer reading them,
  for example by delegating to an option function, as `Node.canDrop` does.
- In templates of preformatted text (`white-space: pre`), bind text with `[textContent]`. Prettier
  re-wraps `{{ }}` inside inline elements and the added whitespace shows.
- A type-only import still counts for the cycle check. A lazily loaded component that needs a
  type from the file that loads it must get that type from a third file (see
  `template-chooser.ts`).
