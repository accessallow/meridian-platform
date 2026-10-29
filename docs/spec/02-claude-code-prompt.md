# Claude Code Prompt: Build "Meridian Platform", a NetBeans-Platform-style framework for Angular

> Paste everything below into Claude Code from an empty directory. Put `01-netbeans-platform-analysis.md` in the same directory so you can read it for background.

---

## Role and goal

You are a principal front-end architect. Build **Meridian Platform**, an open, modular application framework for Angular that reproduces the architecture and developer experience of the **Apache NetBeans Platform** for large, rich, desktop-class web applications. Then build a sample application, **Meridian CRM Studio**, on top of it, which demonstrates every major feature.

Read `01-netbeans-platform-analysis.md` before you start. Your job is to faithfully translate the NetBeans *concepts*, not its Swing APIs. Keep the ideas that make NetBeans scale: strict modules, Lookup, a declarative contribution tree, selection-as-context, capability-based objects and a complete shell for free. Drop the ceremony. Prefer typed TypeScript descriptors over XML, signals over listeners, and composition over inheritance.

Work autonomously. When a design choice is not specified here, make a reasonable decision and record it as a short ADR in `docs/adr/NNN-title.md`. Do not stop to ask questions unless you are blocked.

## Technology baseline

- Use **Angular 22** (the current major). Run `npm view @angular/core version` and `npm view @angular/cli version` first, and use the latest stable 22.x. Use only standalone components, **signals** for state, **zoneless** change detection, `OnPush` everywhere, the new control-flow syntax (`@if`, `@for`), `inject()` rather than constructor injection, and **no NgModules**.
- Use **Angular CDK** for drag-drop, overlay, a11y and focus management, the tree, virtual scrolling and menus. Do **not** use Angular Material components in the platform. The platform has its own lean, themeable widget set built on the CDK, so that applications can brand it completely. The sample app may also use only the platform widgets.
- **TypeScript** in strict mode with `noUncheckedIndexedAccess`.
- **Vitest** for unit tests (the Angular CLI default) and **Playwright** for end-to-end tests.
- **@angular-architects/native-federation** for runtime-loaded plugins. Check that its latest version supports Angular 22 before adopting it. If it does not, write an ADR and implement a minimal import-map plus dynamic `import()` loader yourself, with shared singletons.
- An **Angular CLI multi-project workspace** with npm workspaces. Enforce module boundaries with `eslint-plugin-boundaries` or `dependency-cruiser`, so that a library may import another library only through its `public-api.ts` and only if the dependency is declared in its module descriptor. A boundary check script must fail CI on violations. This is the equivalent of NetBeans' public packages.
- Do not use a third-party docking library. Implement the window system yourself on the CDK, because it is the core of the platform and must integrate with Lookup, actions and persistence.
- Do not use browser storage APIs directly in feature code. All persistence goes through the platform `StorageService` (IndexedDB by default).

## Workspace layout

```
meridian/
  CLAUDE.md                     # conventions for future Claude Code sessions (create it)
  PROGRESS.md                   # phase checklist, kept up to date
  docs/
    adr/
    guide/                      # developer guide (see Phase 10)
  projects/
    platform/
      core/                     # @meridian/core     module system, lookup, registry, lifecycle, storage, i18n, logging
      actions/                  # @meridian/actions  action registry, context actions, callback actions, keybindings, presenters
      windows/                  # @meridian/windows  window system: views, modes, layout, groups, roles, persistence
      shell/                    # @meridian/shell    main window: menubar, toolbars, status bar, quick search, bootstrap
      nodes/                    # @meridian/nodes    Node API, ChildFactory, FilterNode
      explorer/                 # @meridian/explorer ExplorerManager, tree/outline/list/icon views, property sheet
      dialogs/                  # @meridian/dialogs  DialogDisplayer, NotifyDescriptor, wizards
      progress/                 # @meridian/progress progress handles, TaskRunner
      output/                   # @meridian/output   output window, IO tabs, hyperlinks
      notifications/            # @meridian/notifications
      resources/                # @meridian/resources virtual FS, DataObjects, MIME registry, MultiView, savables, undo
      options/                  # @meridian/options  options dialog, preferences
      plugins/                  # @meridian/plugins  plugin catalog, federation loader, Plugin Manager UI
      ui/                       # @meridian/ui       themeable widget kit (buttons, inputs, splitters, tabs, icons, tokens)
      testing/                  # @meridian/testing  test harness: boot a platform with chosen modules
    crm/
      model/  data-memory/  data-rest/  explorer/  editor/  navigator/  actions/  branding/
      app/                      # the host application (crm-studio)
      plugin-reports/           # separately built remote plugin (federated)
    templates/
      module-starter/           # schematic or template for "ng generate module" style scaffolding
```

Every platform library is itself a Meridian module with a descriptor, so the platform is built on its own module system, just as in NetBeans.

## Core API design (implement these contracts; refine names only with an ADR)

### 1. Module system (`@meridian/core`)

```ts
export interface ModuleDescriptor {
  id: string;                              // 'com.acme.crm.explorer' (code name base)
  displayName: MessageRef;
  version: string;                         // specification version (semver)
  implementationVersion?: string;
  activation?: 'regular' | 'autoload' | 'eager';   // default 'regular'
  dependencies?: Record<string, string>;   // moduleId -> semver range
  friends?: string[];                      // modules allowed to use this one's friend API
  provides?: string[];                     // abstract tokens, e.g. 'crm.CustomerRepository'
  requires?: string[];                     // needs SOME enabled module providing the token
  recommends?: string[];                   // soft requirement: warn only
  services?: ServiceRegistration[];        // -> global Lookup (@ServiceProvider)
  layer?: LayerDefinition;                 // -> ContributionRegistry (layer.xml)
  messages?: Record<string, () => Promise<MessageBundle>>; // locale -> lazy bundle
  activate?: (ctx: ModuleContext) => void | Promise<void>; // restored()
  onShowing?: (ctx: ModuleContext) => void;                // @OnShowing
  canExit?: (ctx: ModuleContext) => boolean | Promise<boolean>; // closing() veto
  deactivate?: (ctx: ModuleContext) => void | Promise<void>;     // close()
}
export function defineModule(d: ModuleDescriptor): ModuleDescriptor;
```

- `ModuleManager` keeps the set of known modules, their enabled state, and states for each module (`installed | resolved | enabling | enabled | disabling | failed`).
- **Resolver.** Topologically sort modules, check semver ranges, and satisfy `requires` through `provides`. Enable autoload modules only when needed, and enable eager modules as soon as everything they depend on is enabled. Reject cycles and missing dependencies with **human-readable diagnostics** that explain why each module was refused. Write extensive unit tests for this.
- Each enabled module gets its own **child `EnvironmentInjector`** (the class-loader analogue). Its services are created inside it, and disabling the module destroys it.
- Modules can be enabled and disabled **at runtime**. The registry, Lookup, menus and views must update live. Disabling a module closes its views, after asking `canClose`.
- `ModuleContext` gives each module its own logger, namespaced `Preferences`, a `messages()` accessor, and the module's injector.
- `LifecycleManager` provides `exit()`, which runs the `canExit` vetoes and the `SavableRegistry` check (see section 7), and also wires into `beforeunload`.

### 2. Lookup (`@meridian/core`)

```ts
export type LookupKey<T> = abstract new (...a: any[]) => T | CapabilityToken<T>;
export function capability<T>(name: string): CapabilityToken<T>;

export interface Lookup {
  lookup<T>(key: LookupKey<T>): T | null;
  lookupAll<T>(key: LookupKey<T>): readonly T[];
  result<T>(key: LookupKey<T>): LookupResult<T>;
}
export interface LookupResult<T> {
  readonly instances: Signal<readonly T[]>;   // live, fine-grained
  readonly first: Signal<T | null>;
}
export class InstanceContent { add(o, ...caps); remove(o); set(objs); }
export class AbstractLookup implements Lookup { constructor(content: InstanceContent) }
export class ProxyLookup implements Lookup { setLookups(...l: Lookup[]) }
export const Lookups: {
  fixed(...o: unknown[]): Lookup; singleton(o: unknown): Lookup; empty(): Lookup;
  exclude(l: Lookup, ...keys: LookupKey<unknown>[]): Lookup;
  forPath(folder: string): Lookup;       // over ContributionRegistry instance entries
};
export function defaultLookup(): Lookup; // global services from all enabled modules
```

- Class keys match with `instanceof`, so subclasses match, as in Java. Capability tokens match objects explicitly registered with that token.
- Service registrations support `position`, `supersedes` and lazy instantiation inside the owning module's injector. Provide `injectLookup(key)` and `lookupSignal(key)` helpers so that components can use Lookup ergonomically.
- **Bridge with Angular DI.** Provide `provideFromLookup(token, key)` so that ordinary Angular code can `inject()` platform services. Document when to use DI (inside a module) and when to use Lookup (across modules).
- Implement `GlobalContext.lookup`, the `actionsGlobalContext()` equivalent. It is a `ProxyLookup` that always delegates to the **active view's** Lookup.
- The Lookup implementation is the foundation of everything else. Give it the most thorough tests in the repository, including dynamic add and remove, proxy switching, signal reactivity and ordering.

### 3. Contribution registry, the System FileSystem equivalent (`@meridian/core`)

```ts
export type LayerDefinition = Record<string /* folder path */, LayerEntry[]>;
export interface LayerEntry {
  id: string;                       // unique within folder
  position?: number;
  hidden?: string[];                // ids in this folder to hide (NetBeans `_hidden`)
  ref?: string;                     // shadow/link to another entry path, e.g. 'Actions/Edit/delete'
  attrs?: Record<string, unknown>;  // plain data, readable without loading code
  instance?: () => Promise<unknown> | unknown; // lazy factory; the import() lives here
}
```

- Merge the layers of all enabled modules into one live, signal-backed virtual tree: `registry.folder('Menu/File').entries()` returns a `Signal<ResolvedEntry[]>` that is ordered by position, with hidden entries removed and refs resolved.
- Add a writable **user overlay** that is persisted through `StorageService`. It records reordering, hiding and added entries made by the user, such as a customised toolbar or a changed keymap, and it has a "Reset to defaults" action.
- Standard folders include `Menu/*`, `Toolbars/*`, `Actions/<category>`, `Shortcuts`, `Keymaps/<profile>`, `Windows/Modes`, `Windows/Views`, `Windows/Groups`, `Windows/Roles`, `Options/*`, `Loaders/<mime>/Actions`, `Loaders/<mime>/Factories`, `Editors/<mime>/MultiView`, `QuickSearch`, `Services/*`, `StatusBar/Left` and `StatusBar/Right`, `Templates/*` and `Wizards/*`.
- Provide `ContributionInspector`, a developer view (behind a debug flag) that shows the merged tree and which module contributed each entry, similar to browsing the System FileSystem in NetBeans.

### 4. Actions (`@meridian/actions`)

```ts
defineAction({
  id: 'crm.customer.delete', category: 'Edit',
  displayName: msg('crm.delete'), icon: 'trash',
  context: { key: Customer, cardinality: 'one' | 'many' | 'any' }, // context-aware
  perform: (ctx: readonly Customer[], env) => …,
  enabledWhen?: (ctx) => boolean,
});
defineCallbackAction({ id: 'platform.delete', key: 'delete' }); // delegated to active view's ActionMap
```

- Context-aware actions are enabled through computed signals over `GlobalContext`, so no listeners need to be wired.
- **Callback actions** are Cut, Copy, Paste, Delete, Rename, Find, Undo, Redo, Save, Save All, Close, Select All and Refresh. A view registers handlers in its `ActionMap` through `ViewContext`.
- **Presenters.** Actions render in the menubar (CDK Menu with keyboard navigation and mnemonics), toolbars (icon buttons, toggle, dropdown) and context menus (built from `Node.actions()` and `Loaders/<mime>/Actions`). Actions may provide custom presenter components.
- **KeybindingService.** Keymap profiles ("Meridian Default", "Eclipse-like") come from the `Keymaps/*` folders. Chord sequences such as `Ctrl+K Ctrl+S` are supported. Bindings follow scope precedence (focused view, then the window, then global). Avoid shortcuts the browser reserves, and document the substitutes. Include an editor UI in Options → Keymap.
- **Quick Search** (`Ctrl+I`) and a **command palette** (`Ctrl+Shift+P`). Modules register providers in the `QuickSearch` folder. Actions, open views and options are built in.

### 5. Window system (`@meridian/windows`)

- **View registration** (the TopComponent equivalent):

```ts
registerView({
  id: 'crm.customersExplorer', component: () => import('./customers-explorer.view').then(m => m.CustomersExplorerView),
  mode: 'explorer', openAtStartup: true, singleton: true,
  persistence: 'always' | 'onlyOpened' | 'never',
  displayName: msg('crm.customers'), icon: 'users',
  menuPath: 'Menu/Window', menuPosition: 100,
});
```

- A view component injects `ViewContext`, which gives it `setLookup()` (or `lookupContent`), `displayName`, `htmlDisplayName`, `icon`, `tooltip`, `dirty`, `actionMap`, `undoRedo`, `requestActive()`, `close()` and `activatedNodes`. A view can also implement the optional hooks `onViewOpened`, `onViewClosed`, `onViewShowing`, `onViewHidden`, `onViewActivated`, `onViewDeactivated`, `canClose(): boolean | Promise<boolean>` and `serializeState()`/`restoreState()`.
- **Layout engine.** The layout is a tree of split nodes (horizontal or vertical, with weights) and mode nodes (tabbed stacks of views). The standard modes are `editor`, `explorer`, `navigator`, `properties`, `output`, plus four **sliding sides** (left, right, bottom, top). Modules can define new modes in `Windows/Modes`.
- **User interactions.** Users can drag a tab to reorder it, move it to another mode, or split a mode on any edge (show drop indicators). Double-click maximises and restores. Users can minimise to a sliding side and slide the panel in on hover or click. Floating panels are in-page draggable and resizable windows. Tabs have context menus (Close, Close Others, Close All, Close Document Windows, Float, Dock, Minimize, Maximize, Clone where supported). Splitters are resizable and keyboard accessible. `Ctrl+Tab` switches views and `Shift+Escape` maximises.
- The **editor mode** gets document-style tabs with a dirty indicator, a tab overflow dropdown and a "Close all documents" action.
- **Groups** (`Windows/Groups`) open and close sets of views together. **Roles** (`Windows/Roles`) are named layouts with `WindowManager.setRole('reports')`.
- **Persistence.** Save the layout, open views and their state per role through `StorageService`, debounced, and restore everything on startup. Include a "Reset Windows" action.
- **Activation.** Exactly one view is active at a time. The active view's Lookup feeds `GlobalContext`, and focus tracking must be exact and accessible.
- The window system must be fully keyboard operable and meet WCAG 2.2 AA, with ARIA roles for tabs, splitters, menus and trees.

### 6. Nodes, Explorer and Property Sheet (`@meridian/nodes`, `@meridian/explorer`)

```ts
export abstract class Node {
  readonly displayName: WritableSignal<string>;
  readonly htmlDisplayName?: Signal<string | null>;
  readonly icon: Signal<IconRef>;
  readonly shortDescription: Signal<string>;
  readonly lookup: Lookup;
  readonly children: Children;                 // Children.LEAF or Children.create(factory, { async: true })
  actions(context: boolean): ActionRef[];
  preferredAction(): ActionRef | null;
  propertySets(): PropertySet[];
  canRename / setName, canDestroy / destroy, canCopy / canCut, clipboardData(), drop handlers
}
export abstract class ChildFactory<K> {
  abstract createKeys(signal: AbortSignal): Promise<K[]> | Observable<K[]>;
  abstract createNode(key: K): Node | Node[] | null;
  refresh(): void;
}
export class FilterNode extends Node { /* decorate or filter another node */ }
export class BeanNode<T> extends Node { /* properties derived from a typed schema */ }
```

- `ExplorerManager` holds `rootContext`, `exploredContext` and `selectedNodes` (signals), and supports vetoable selection. Provide it in a component's `providers` so that all descendant explorer views share it. Angular's element-injector hierarchy replaces `ExplorerManager.Provider` lookup.
- Implement `explorerLookup(manager)`, the equivalent of `ExplorerUtils.createLookup`, which exposes the selected nodes and their lookups as the view's Lookup.
- **Views.**
  - `<mp-tree-view>`: virtual scrolling, async children with a "Please wait…" placeholder, keyboard navigation, type-ahead, multi-select and drag-drop between nodes.
  - `<mp-outline-view [columns]>`: a tree-table whose columns come from node properties, with sortable columns.
  - `<mp-list-view>` and `<mp-icon-view>`.
  - `<mp-choice-view>`: a dropdown.
- `<mp-property-sheet>` renders the property sets of the selected nodes with categories, sorting, a description area, read-only and hidden flags, and multi-node editing that shows shared properties with mixed-value indication. It has a **property editor registry** keyed by type (string, number, boolean, enum, date, color, a custom editor dialog) that modules can extend. The standard "Properties" view (`properties` mode) follows `GlobalContext`.
- A standard **Navigator** view shows panels contributed per context type, which update as the selection changes.

### 7. Resources, DataObjects, MultiView, Savable and Undo (`@meridian/resources`)

- `ResourceProvider` is a virtual file system abstraction with `ResourceObject` (path, name, MIME type, attributes, content, events). Ship an in-memory provider and an IndexedDB provider, and document an interface for REST-backed providers.
- **MIME resolution** is registered through the layer.
- **DataObject factories.** `Loaders/<mime>/Factories` turns a `ResourceObject` into a `DataObject` whose Lookup carries the capabilities `Openable`, `Editable`, `Savable`, `Closable`, `Renameable` and the node delegate.
- **MultiView.** A document opens in one editor-mode view with switchable elements registered under `Editors/<mime>/MultiView` with a position. Elements from other modules can be contributed to a type. Each element has its own toolbar and its own `undoRedo`, and elements share the DataObject.
- `SavableRegistry` is global. It drives the dirty asterisk on tabs, **Save** and **Save All**, and the save prompt on close and on exit, with the choices Save, Discard and Cancel.
- `UndoRedoManager` keeps per-view undo and redo of compound edits with limits. The global Undo and Redo callback actions target the active view.

### 8. Dialogs, wizards, progress, output, notifications and status bar

- `DialogDisplayer.notify(new NotifyDescriptor.Confirmation(...))`, `.Message`, `.InputLine`, and `DialogDescriptor` with a custom component, validation and an "OK enabled only when valid" rule. All dialogs use CDK Overlay and trap focus.
- **Wizard framework.** `WizardDescriptor` has an ordered list of panels, each a component plus a validity signal. It supports dynamic panel lists (branching), a steps side bar, Back, Next, Finish and Cancel, an error and warning message line, and async finish with progress. Wizards are registered in `Wizards/*`. Provide a "New…" (`Templates/*`) infrastructure like NetBeans' New File wizard.
- `ProgressService.createHandle(name, { cancellable })` supports determinate and indeterminate progress, shows in the status bar, and opens a popup with all running tasks. `TaskRunner` provides throttled queues, `AbortSignal` cancellation and an optional Web Worker execution helper.
- **Output window.** `IOProvider.getIO(name)` returns `out` and `err` writers, plus hyperlinks with click handlers, colour (ANSI subset), clear, find, word wrap and named tabs.
- **Notifications.** Balloons with priority and actions, plus a notification centre with a history.
- **Status bar.** Left side: transient `StatusDisplayer` text. Right side: contributed widgets from `StatusBar/Right`, the progress indicator and the notification bell.

### 9. Options and preferences (`@meridian/options`)

- An Options dialog with top-level categories and sub-tabs contributed in `Options/*`. It has keyword search across panels and a shared Apply, OK and Cancel transaction: each panel controller implements `load()`, `isChanged()`, `isValid()`, `apply()` and `cancel()`.
- `Preferences.forModule(id)` gives typed, namespaced, signal-backed key-value pairs with change events, persisted through `StorageService`.
- Built-in panels include **Appearance** (theme light, dark or system, density, font size), **Keymap** and **General**.

### 10. Internationalisation, branding and theming

- Each module has message bundles per locale with ICU message format (plural, select) and lazy loading. `msg('key', params)` returns a signal. There is a runtime locale switch. Use runtime i18n here, not `@angular/localize`, because plugins load at runtime.
- **Branding overlay.** The application supplies `branding.ts`, which can override any module's messages, icons, application name, splash or loading screen, favicon and design tokens. This is the NetBeans branding equivalent, so the CRM app must never fork platform strings.
- **Theming.** Design tokens are CSS custom properties defined in `@meridian/ui`, with light and dark themes, a compact and a comfortable density, and a high-contrast check.

### 11. Plugins and the update centre (`@meridian/plugins`)

- A plugin catalogue is a JSON file listing plugins with id, version, description, licence, dependencies, the remote entry URL and an **integrity hash**. The application is configured with allowed catalogue URLs.
- **Native Federation** loads remote plugin modules at runtime. Angular, the CDK, RxJS and every `@meridian/*` package are **shared singletons**, so a remote plugin sees the same Lookup and registries.
- The **Plugin Manager** view has Available, Installed and Updates tabs. Users can install, uninstall, enable, disable and update plugins. A dependency resolution preview shows what else will be enabled or why something cannot be installed. A licence accept step is included. Installed plugins and their enabled state are persisted, and the next startup reloads them.
- Treat remote code as trusted only from allow-listed catalogues. Document the security model in `docs/guide/security.md`.

### 12. Shell and bootstrap (`@meridian/shell`)

```ts
bootstrapMeridian({
  branding,
  modules: [coreModule, windowsModule, ..., crmExplorerModule, ...],   // statically bundled modules
  catalogs: ['/plugins/catalog.json'],
  storage: indexedDbStorage('crm-studio'),
});
```

- The main window consists of the menubar, the toolbar rows (users can customise them through a "Customize Toolbars" dialog that writes to the overlay), the docking area, and the status bar.
- Startup sequence: show the branded splash and progress, resolve modules, load messages, call `activate`, restore the window layout, show the main window, call `onShowing`.
- Provide a global `ErrorHandler` that logs errors and shows an "Unexpected exception" notification with details, like the NetBeans exception reporter.
- Ship `@meridian/testing`: `createTestPlatform({ modules })` boots a headless platform for unit tests of modules.

## The sample app: Meridian CRM Studio

Build a CRM workbench that demonstrates every feature above. Seed realistic mock data: about 200 customers, 1,500 orders and 60 products, generated deterministically.

| Module | Demonstrates |
|---|---|
| `crm.model` | An API-only module (public API, autoload) with `Customer`, `Order` and `Product` types and the `CustomerRepository` capability token. Other modules depend only on this module. |
| `crm.data.memory` | Provides `CustomerRepository` through the global Lookup, stored in IndexedDB. Regular, enabled by default. |
| `crm.data.rest` | An alternative provider for a fake REST API (MSW or a tiny local mock), **disabled by default**. Enabling it in the Plugin Manager live-swaps the data source using `supersedes`, which demonstrates service replacement. |
| `crm.explorer` | A "Customers" explorer view: a Customers → Customer → Orders → Order tree with async `ChildFactory`, a Products folder, an Outline view toggle, context menus, drag an order to another customer to reassign it, rename in place, and a delete callback. |
| `crm.editor` | Customers open as documents in a MultiView with **Form** (validated), **JSON Source** and **History** (an undo log). It supports dirty state, Save, Save All, the close prompt and per-view undo and redo. |
| `crm.navigator` | A Navigator panel that listens to `GlobalContext` for `Customer` and shows that customer's orders and totals, with **no dependency on `crm.explorer`**. This is the classic selection-decoupling demo. |
| `crm.actions` | A **New Customer wizard** with three steps, a branch for business or individual customers, and validation. It also contributes the context-aware actions Delete Customer (one or many), Export to CSV (many, with progress, cancellable and logging to the Output tab "Export") and Refresh, plus menu, toolbar and keymap entries and Quick Search providers for customers and orders. |
| `crm.branding` | The application name, icons, splash, theme tokens, and overrides of a few platform strings. |
| `crm.reports` (remote) | A **separately built and served** federated plugin that appears in the catalogue but is not installed. Installing it from the Plugin Manager adds a Reports menu, a "Sales Dashboard" view (SVG charts, no external chart dependency), a Reports options panel, a `reports` role (layout), and an extra MultiView element "Insights" on the customer editor, all without reloading the page. |

The Properties view must edit the selected customer's properties live, including multi-select editing. An eager module `crm.reports.navigatorbridge` must activate only when both `crm.navigator` and `crm.reports` are enabled, to demonstrate eager modules.

Include a `README.md` with the commands to run: `npm start` starts the host app and the plugin server together, and `npm test` and `npm run e2e` run the tests. Add a **guided tour** in `docs/guide/tour.md` that walks through each demo.

## Delivery plan

Work in phases. At the end of each phase, all tests and the boundary check must pass, you update `PROGRESS.md`, and you make a git commit with a conventional message. Do not start the next phase while the current phase is red.

0. **Setup.** Verify the current versions. Create the workspace, lint, the boundary rules, Vitest, Playwright, CI script, `CLAUDE.md` (conventions, how to add a module, testing rules) and the first ADRs.
1. **Core.** Implement Lookup, the module system and resolver, the contribution registry and overlay, lifecycle, `StorageService`, i18n, logging and `@meridian/testing`. Aim for at least 90% test coverage of `core`.
2. **Actions and shell skeleton.** Build the action registry, context and callback actions, keybindings, menubar, toolbars, status bar and Quick Search.
3. **Window system.** Implement views, modes, layout, drag and drop, sliding sides, floating panels, maximise, groups, roles and persistence, with Playwright tests for docking.
4. **Nodes and Explorer.** Implement the Node API, the views, the Property Sheet, the property editors and the Navigator.
5. **Dialogs, wizards, progress, output and notifications.**
6. **Resources.** Implement the resource system, DataObjects, MultiView, `SavableRegistry` and undo/redo.
7. **Options, preferences, branding and theming.**
8. **Plugins.** Implement the plugin catalogue, federation loader and Plugin Manager.
9. **CRM Studio.** Build all sample modules and the remote plugin, and write end-to-end tests for every demo in the table above.
10. **Documentation and polish.** Write `docs/guide/` in the spirit of the NetBeans Platform tutorials: Getting Started, "Your First Module", Lookup in Depth, Window System, Nodes and Explorer, Actions, Writing a Plugin, Branding, and a "NetBeans → Meridian" migration and mapping guide. Then run an accessibility pass with axe in Playwright, check performance (startup under 2 seconds with all CRM modules, and tree virtualisation tested with 10,000 nodes) and finish with a final cleanup.

## Quality bar and rules

- Public APIs are small, documented with TSDoc, and exported only from `public-api.ts`. Mark anything experimental with `@experimental`.
- Platform code must never import from CRM code. CRM modules communicate only through `crm.model` capabilities, Lookup and the registry.
- Every contribution must be lazy. Opening the app must not load the code of views or actions that are not shown. Check this with a test that inspects the loaded chunks.
- No `any` without a comment. No direct DOM manipulation outside directives. No `localStorage` in feature code.
- Keep visual design restrained and professional, in the style of a desktop IDE: dense, keyboard-first, with clear focus rings and both themes.
- When you finish, print a summary of what was built, the known limitations, and suggested next steps (for example a real pop-out window using the Window Management API, collaborative editing, and a visual graph library like the NetBeans Visual Library).
