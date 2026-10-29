# The NetBeans Platform: A Deep Analysis (and What It Means for the Web)

## 1. What the NetBeans Platform actually is

The NetBeans Platform is the application framework underneath the NetBeans IDE, extracted so that anyone can build large, modular desktop applications on it. It is written in Java with Swing. Apache NetBeans ships the IDE as a set of "clusters" (platform, ide, java, and so on). The `platform` cluster on its own is a complete, application-agnostic rich-client runtime. Many other products were built on it, including Gephi, VisualVM, the NASA/ESA mission tools, Boeing and Airbus engineering tools, and the old Oracle/Sun developer studios.

People who build with it usually admire it for one quality: it makes very large applications cheap to extend and hard to tangle. Most of what follows explains how it achieves that. The short version is that the platform has a few simple mechanisms that compose together. These are strict modules, a type-safe service and capability registry called **Lookup**, and a declarative, mergeable configuration tree called the **System FileSystem**. Selection, actions, windows and data are all expressed through those three.

## 2. The layered architecture

The platform has four layers. Each layer depends only on the layers below it.

| Layer | Key APIs | Responsibility |
|---|---|---|
| Runtime container | Bootstrap, Startup, Module System, Utilities (Lookup), File System | Loads modules, resolves dependencies, provides service lookup and the configuration tree |
| Core UI infrastructure | Window System, Actions, Nodes, Explorer & Property Sheet, Dialogs, Options | The generic application shell and its interaction model |
| Data & content | Filesystems, Datasystems (DataObject/DataLoader), MultiView, Editor, Visual Library | Mapping files and resources to typed objects and editors |
| Services | Progress, Output Window, Notifications, Quick Search, Auto Update, Help, Branding | Cross-cutting features every serious app needs |

The minimal runtime container is only the first row, which is about five JARs. Everything else is an ordinary module that happens to ship with the platform. The platform is built on its own module system, so even the window system can in principle be replaced.

## 3. The module system (the runtime container)

A NetBeans module is a JAR with a manifest. The manifest headers define its contract with the rest of the application:

- `OpenIDE-Module` is the module's identity (a code name base such as `com.acme.customers`).
- `OpenIDE-Module-Specification-Version` is the public API version that other modules depend on.
- `OpenIDE-Module-Implementation-Version` identifies the build.
- `OpenIDE-Module-Module-Dependencies` lists other modules with minimum specification versions, or an exact implementation version for "friend" or implementation dependencies.
- `OpenIDE-Module-Public-Packages` lists the packages other modules may compile against. Every other package is private and is enforced at class-loading time.
- `OpenIDE-Module-Friends` restricts a semi-public API to named modules.
- `OpenIDE-Module-Provides`, `-Requires`, `-Needs` and `-Recommends` declare abstract capabilities. For example, a module can require "some implementation of `org.openide.windows.IOProvider`" without naming the module that supplies one. This is dependency inversion at the module level.
- `OpenIDE-Module-Layer` points to the module's contribution to the System FileSystem.
- `OpenIDE-Module-Install` names an optional lifecycle class.

Each module gets its own class loader, so private classes really are invisible to other modules. Modules come in three activation types. **Regular** modules are enabled by the user or the application. **Autoload** modules are enabled only when something enabled depends on them, which makes them useful for libraries. **Eager** modules switch on as soon as all their dependencies are satisfied, which makes them useful for bridges and glue between two optional features. Modules can be enabled, disabled, installed and uninstalled at runtime. The container recomputes the dependency graph and refuses to start anything whose dependencies cannot be met. It also explains why it refused.

Lifecycle hooks used to come from `ModuleInstall`, with the methods `validate`, `restored`, `closing` (which can veto) and `close`. Modern code uses annotations instead: `@OnStart`, `@OnStop` and `@OnShowing`, the last of which runs once the main window is visible. The `closing` veto is what lets an application ask "You have unsaved changes, exit anyway?" through a central mechanism.

At the build level, modules are grouped into **suites**. A finished application is a suite plus a selection of platform clusters, with branding applied.

**Why it matters:** the module boundary is enforced, not just conventional. Teams can own modules, APIs can evolve with semantic versions, and features can be optional, swappable or third-party without anyone touching the core.

## 4. Lookup: the heart of the platform

`org.openide.util.Lookup` is a small API, and almost everything else in the platform builds on it. A Lookup is a bag of objects that you query by type:

```java
Customer c = lookup.lookup(Customer.class);                 // one or null
Collection<? extends Customer> all = lookup.lookupAll(Customer.class);
Lookup.Result<Customer> r = lookup.lookupResult(Customer.class);
r.addLookupListener(ev -> refresh(r.allInstances()));       // live and observable
```

Lookup is used in three different roles.

**Global service registry.** `Lookup.getDefault()` returns every service registered by every enabled module through `@ServiceProvider(service = X.class, position = 100, supersedes = "...")`. A module that needs a `CustomerRepository` asks the default Lookup for one. It does not know which module provides it, and the user can replace the implementation by installing a different module. The `position` value orders competing providers, and `supersedes` lets one implementation hide another.

**Per-object capabilities.** Nodes, DataObjects and TopComponents each expose their own `getLookup()`. Instead of an object implementing a dozen interfaces, it carries capability objects in its Lookup: `Openable`, `Savable`, `Closable`, `Renameable`, the domain object itself, and so on. Capabilities can appear and disappear dynamically. For example, a `Savable` is added to the Lookup when a document becomes dirty and removed when it is saved. Older code called these capabilities "cookies".

**Context and selection.** `Utilities.actionsGlobalContext()` is a proxy Lookup that always reflects the Lookup of the currently activated window. That window's Lookup in turn reflects the currently selected Nodes. This is how loose coupling works across the whole UI. A "Navigator" window in module B can listen for `Customer` objects in the global context and update itself whenever the user selects a customer in an explorer window in module A, and neither module knows the other exists.

The building blocks are `AbstractLookup` plus `InstanceContent` (a mutable Lookup), `ProxyLookup` (merges several Lookups and can switch them at runtime), `Lookups.fixed`, `Lookups.singleton`, `Lookups.exclude`, and `Lookups.forPath("Some/Folder")`. That last one creates a Lookup over a folder in the System FileSystem, which is how named extension points are built.

**Why it matters:** Lookup gives you inversion of control, a capability-based object model and a selection bus with one consistent, observable API. That uniformity is the main reason NetBeans applications stay decoupled.

## 5. The System FileSystem and layers

Every module can contribute an XML "layer" file, which is usually generated from annotations today. The platform merges all enabled modules' layers into one virtual, hierarchical tree called the **System FileSystem**, reached via `FileUtil.getConfigRoot()`. Its top-level folders form the application's declarative configuration:

- `Menu/File`, `Menu/Edit`, … build the menu bar.
- `Toolbars/…` build the toolbars.
- `Actions/<category>/…` holds the action definitions.
- `Shortcuts/` and `Keymaps/<profile>/` hold key bindings.
- `Windows2/Modes`, `Windows2/Components` and `Windows2/Groups` define the window system's layout.
- `OptionsDialog/…` holds the options panels.
- `Loaders/<mime>/…` holds the per-MIME-type data loaders, actions and factories.
- `Editors/<mime>/…` holds editor features.
- `QuickSearch/…` holds Quick Search providers.
- `Services/…` holds service instances available through `Lookups.forPath`.

Entries carry a `position` attribute, so ordering is resolved across modules without coordination. A module can hide another module's entry by declaring `name_hidden`. The tree is also **writable**. User customisations, such as a rearranged toolbar or a changed shortcut, are written to an overlay in the user directory (`config/`), and that overlay sits above the module layers. Removing a module removes its contributions automatically.

Modern NetBeans code rarely writes the XML by hand. Annotations such as `@ActionRegistration`, `@ActionReference(path = "Menu/File", position = 300)`, `@TopComponent.Registration(mode = "explorer")`, `@OptionsPanelController.SubRegistration` and `@ServiceProvider` generate layer entries at compile time.

**Why it matters:** the UI is data. Modules contribute to it without touching the code that renders it, ordering and overriding are built in, contributions are lazy (a menu item exists long before its action class is loaded), and per-user customisation comes for free.

## 6. The window system

The window system is the most visible part of the platform and the part people most associate with the "NetBeans feel".

A **TopComponent** is a dockable window. It has a display name, an icon, a tooltip, an activated-nodes property (which feeds selection into the global context), an `ActionMap`, an `UndoRedo` manager and its own Lookup. Its lifecycle methods are `componentOpened`, `componentClosed`, `componentShowing`, `componentHidden`, `componentActivated`, `componentDeactivated` and `canClose`. Its persistence type (`ALWAYS`, `ONLY_OPENED` or `NEVER`) controls whether it is serialised between sessions.

A **Mode** is a dockable area that holds a tabbed stack of TopComponents. The standard modes include `editor`, `explorer`, `properties`, `output`, `navigator`, `commonpalette`, and the sliding sides (`leftSlidingSide` and so on). Modules can define new modes. Modes are arranged in a split layout with weights. Each TopComponent can be docked, slid into a side bar (minimised), floated in a separate window or maximised. Users rearrange everything by drag and drop, and the layout is saved and restored.

**TopComponentGroups** open and close sets of windows together. For example, the debugger windows appear when a debug session starts and disappear when it ends. **Roles** (`WindowManager.setRole`) switch between whole named layouts, much like perspectives in Eclipse.

Window registration is declarative: `@TopComponent.Registration(mode = "explorer", openAtStartup = true)` plus an `@ActionReference` that places a "Window → Customers" menu item.

**Why it matters:** module authors write panels, and the platform supplies a full professional docking UI with persistence. This is the "free" part of the platform that saves the most effort.

## 7. The Actions API

Actions are registered declaratively and created lazily. There are three important kinds.

**Always-enabled actions** are ordinary commands.

**Context-aware actions** are declared with a constructor that takes the context type, for example `public DeleteCustomerAction(List<Customer> context)`. The platform watches `actionsGlobalContext()`, enables the action only when the required type, with the required cardinality, is present in the current selection, and passes that context in when the action runs. The action never needs to know where the selection came from.

**Callback actions** are global actions such as Copy, Cut, Paste, Delete, Find and Rename. Their behaviour is delegated to whichever TopComponent is focused, through that component's `ActionMap` and a well-known key. A single "Delete" menu item, button and shortcut therefore does the right thing in every window, and is disabled in windows that do not support it.

Actions are placed into menus, toolbars and context menus through layer references. They can supply custom **presenters**, such as a toolbar dropdown or a dynamic submenu. Key bindings live in `Shortcuts/` and in named **keymap profiles** that the user can switch between and edit.

## 8. Nodes, Explorer views and the Property Sheet

The **Nodes API** is a presentation model over arbitrary business objects. A `Node` has a display name, HTML display name, icon, short description, children, a Lookup, actions, a preferred action (on double-click), property sets, rename/destroy/copy/cut support, and drag-and-drop and clipboard behaviour. `AbstractNode`, `BeanNode` (reflection over a JavaBean) and `FilterNode` (decorates and filters another node) cover most needs. Children are built with `ChildFactory`. Its `createKeys` method can run asynchronously, in which case the tree shows a "Please wait…" placeholder, and its `createNodeForKey` method maps each key to a node.

The **Explorer API** separates the node model from the view. An `ExplorerManager` holds a root context, an explored context and the selected nodes. Views such as `BeanTreeView`, `OutlineView` (a tree-table), `ListView`, `IconView` and `ChoiceView` find the nearest `ExplorerManager.Provider` by walking up the component hierarchy. Several views can therefore share one manager and stay in sync. `ExplorerUtils.createLookup` turns the manager's selection into the TopComponent's Lookup, which connects the explorer to global selection.

The **Property Sheet** renders the `Node.PropertySet`s of the selected nodes, with type-aware property editors, custom editors, read-only and hidden flags, and multi-node editing that shows shared properties. Because it reads selection from the global context, any module's nodes are editable in the standard Properties window without extra code.

**Why it matters:** wrap your domain in Nodes, and trees, tables, context menus, property editing, drag-and-drop and selection-driven actions all work together immediately.

## 9. Filesystems, Datasystems and MultiView

The **Filesystems API** (`FileObject`) abstracts storage: local disk, JAR, memory, remote, and the System FileSystem itself. Each type has events, attributes and MIME resolution.

The **Datasystems API** maps files to typed objects. A registered `DataLoader`, or `@DataObject.Registration(mimeType = "text/x-customer+xml")`, turns matching `FileObject`s into `DataObject`s. A DataObject's Lookup carries capabilities such as open, edit, save and its Node (`getNodeDelegate`). Actions and editors are registered per MIME type under `Loaders/<mime>/`.

**MultiView** lets one document open in a single window with several switchable perspectives, for example "Source | Design | History". Each perspective is a `MultiViewElement` registered for a MIME type, and modules can add perspectives to other modules' file types.

## 10. Dialogs, wizards, progress, output and notifications

`DialogDisplayer` with `NotifyDescriptor` gives standard message, confirmation and input dialogs. `DialogDescriptor` wraps custom panels in a dialog with validation. **WizardDescriptor** drives multi-step wizards. Each panel validates itself and reports whether it is valid, a side bar lists the steps, the steps can be dynamic, and the wizard ends in a Finish handler. The New Project and New File wizards are built this way, and modules contribute templates and wizards through layers.

`ProgressHandle` shows determinate or indeterminate progress in the status bar, with cancellation. `RequestProcessor` provides managed background thread pools, so modules do not create raw threads. The **Output Window** (`IOProvider`/`InputOutput`) gives modules named tabs with coloured text, hyperlinks (`OutputListener`) and input. `StatusDisplayer` shows transient status messages, and `NotificationDisplayer` shows balloon notifications that are also kept in a notifications list.

## 11. Options, preferences, undo/redo and saving

The **Options dialog** collects top-level categories and sub-panels from all modules (`@OptionsPanelController.TopLevelRegistration` and `SubRegistration`), with keyword search and a shared Apply/Cancel cycle. `NbPreferences.forModule(Class)` gives each module its own namespaced preferences, stored in the user directory.

Each TopComponent can supply an `UndoRedo` manager, and the global Undo and Redo actions always operate on the focused window's manager.

`Savable` and `AbstractSavable` register dirty objects in a global registry. "Save All" walks that registry, the window tab shows the modified state, and closing or exiting asks about unsaved work through the lifecycle veto.

## 12. Internationalisation, branding and updates

Strings live in `Bundle.properties` files per package, usually declared with `@NbBundle.Messages`, and locale variants sit beside them. **Branding** is an overlay mechanism. An application ships alternative versions of any module's resource bundles and images, selected by a branding token, so it can rename "NetBeans" to "Acme Studio" or replace the splash screen and icons without forking modules.

**Auto Update** reads update-centre catalogues (`updates.xml`) that list signed `.nbm` module packages with dependencies and licences. The Plugin Manager UI lets users browse, install, update, enable, disable and uninstall modules. The module system's dependency resolver ensures that what gets installed can actually run.

Other services round out the platform: **Quick Search** (a global search box that queries providers registered by modules), the **Visual Library** (a scene/widget framework for graph editors), **Help**, logging with a UI exception reporter, command-line option processors and OSGi interoperability.

## 13. The design philosophy, distilled

The platform works because of a few principles that support one another.

1. **Strict modularity with explicit, versioned APIs.** Private means private.
2. **Inversion through Lookup.** Consumers ask for capabilities, not implementations. Services, capabilities and selection all use the same observable mechanism.
3. **Declarative, lazy contribution.** The UI is a merged configuration tree, nothing is loaded until it is needed, and ordering and overriding are built in.
4. **Selection is context.** Actions, property sheets and auxiliary views react to "what is selected in the active window" without knowing who produced it.
5. **Capability-based objects.** Behaviour is attached to objects through their Lookups and can change at runtime, instead of being fixed in inheritance hierarchies.
6. **A complete shell for free.** Docking, persistence, menus, keymaps, progress, output, options, wizards, undo, save handling and updates are all provided, so modules contain only domain logic and panels.
7. **Persistence and user customisation by default.** Layout, preferences and UI tweaks survive restarts with no work from module authors.

## 14. Weaknesses worth not copying

The platform's real costs are a steep learning curve (the many APIs are interdependent), heavy Swing-era UI technology, verbose boilerplate in older APIs (cookies, `ModuleInstall`, hand-written layers), slow startup for large module sets, and documentation scattered across twenty years of tutorials. A web reimplementation should keep the concepts, reduce the ceremony, use typed and declarative TypeScript instead of XML, and offer a gentle "hello module" path.

## 15. Translating the platform to the web: the hard problems

**No class loaders.** Module privacy has to be enforced at build time (package exports, lint boundaries) and at runtime (a module receives only the APIs it declared). Each module can get its own Angular `EnvironmentInjector`, which is a close analogue to a per-module class loader: isolated, disposable and parented to the platform.

**Type erasure.** TypeScript interfaces do not exist at runtime, so Lookup queries need runtime keys. These can be classes (matched with `instanceof`, which mirrors Java) or explicit capability tokens (`capability<Openable>('Openable')`).

**Observability.** Lookup results map naturally to Angular **signals**. `result.instances()` is a computed signal, so views and action enablement update automatically and fine-grained.

**Hierarchical discovery.** NetBeans finds an `ExplorerManager.Provider` by walking up the Swing component tree. Angular's hierarchical element injector already does exactly this. A component that provides an `ExplorerManager` makes it visible to all view components below it.

**Lazy contributions.** Module manifests must be loadable without loading the module's code. Contributions are plain data that point at lazy `import()` factories, so a menu item can render before its action's bundle is fetched.

**Runtime plugins.** Installing a module after deployment requires loading separately built bundles that share the platform's singletons (Angular core, the Lookup, the registries). Native Federation (import maps and ES modules) is the most suitable technique for Angular.

**Persistence.** The user directory becomes a storage abstraction, backed by IndexedDB by default and replaceable with a server-side profile store.

**Windowing inside a browser tab.** Floating windows become in-page floating panels, with an optional real pop-out window later. Everything else (modes, splits, tabs, sliding sides, maximise, roles, persistence) can be rebuilt with the Angular CDK.

**Keyboard conflicts.** Browser shortcuts (Ctrl+N, Ctrl+W, Ctrl+T) cannot be overridden, so default keymaps must avoid them or use alternatives.

**Security.** Remote plugins run with full page privileges. The update centre needs signed or allow-listed sources and integrity hashes, which correspond to NBM signature verification.

## 16. Concept mapping: NetBeans Platform → Angular platform

| NetBeans | Web/Angular equivalent |
|---|---|
| Module JAR + manifest | Library package + typed `ModuleDescriptor` (id, version, dependencies, provides/requires, activation type) |
| Public packages / friends | `public-api.ts` exports + lint-enforced boundaries + `friends` list checked at build time |
| Module class loader | Per-module `EnvironmentInjector` + lazy `import()` chunk |
| Regular / autoload / eager | Same three activation types, resolved by a topological dependency resolver |
| `@OnStart` / `@OnStop` / `@OnShowing` / `closing()` veto | `onStart` / `onStop` / `onShowing` hooks + async `canExit` veto (also wired to `beforeunload`) |
| `Lookup`, `InstanceContent`, `ProxyLookup`, `Lookups.forPath` | Same API in TypeScript, with results exposed as signals |
| `@ServiceProvider(position, supersedes)` | `services: [{ token, useClass/useFactory, position, supersedes }]` in the descriptor |
| `Utilities.actionsGlobalContext()` | `GlobalContext` service: a proxy Lookup over the active view's Lookup |
| System FileSystem + layer.xml | `ContributionRegistry`: a merged virtual folder tree from descriptors, with `position`, `hidden` and a persisted user overlay |
| TopComponent | View component + injected `ViewContext` (lookup, display name, dirty, actionMap, undoRedo, lifecycle hooks) |
| Modes, sliding sides, groups, roles | Docking layout engine built on Angular CDK, with modes, groups, roles and persistence |
| Context-aware / callback actions, presenters | `ActionRegistry` with context enablement via signals, an action-map delegation, and presenter components |
| Shortcuts + keymap profiles | `KeybindingService` with profiles and a user overlay |
| Nodes, ChildFactory, FilterNode | `Node` class with signals, async `ChildFactory`, `FilterNode` |
| ExplorerManager + views | `ExplorerManager` provided in the element injector + tree, outline, list and icon view components |
| Property Sheet + PropertyEditors | `<property-sheet>` + property editor registry keyed by type |
| FileObject / DataObject / MIME loaders | `ResourceProvider` (virtual FS) + `DataObject` factories registered by MIME type |
| MultiView | MultiView editor host + elements registered per MIME type |
| DialogDisplayer, NotifyDescriptor, WizardDescriptor | `DialogDisplayer` service + wizard framework on CDK Overlay |
| ProgressHandle, RequestProcessor | `ProgressService` + `TaskRunner` (AbortSignal, optional Web Workers) |
| Output Window, StatusDisplayer, NotificationDisplayer | Output view with tabs and hyperlinks, status bar service, notification centre |
| Options dialog + NbPreferences | Options registry/dialog + namespaced, signal-backed `Preferences` |
| UndoRedo.Manager, Savable | Per-view undo manager, `SavableRegistry`, Save All, dirty tabs |
| Bundle.properties, branding | Per-module message bundles with ICU formatting + a branding overlay (strings, icons, theme tokens) |
| Update centre + Plugin Manager | Plugin catalogue JSON + Native Federation remotes + Plugin Manager UI |
| Quick Search | Command palette / Quick Search with provider registration |
