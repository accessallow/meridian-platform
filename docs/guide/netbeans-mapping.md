# NetBeans → Meridian

A map for NetBeans Platform developers. Meridian keeps the NetBeans concepts and drops the Swing
APIs: typed descriptors instead of XML, signals instead of listeners, composition instead of
inheritance.

## Modules and the runtime

| NetBeans                                 | Meridian                                                       |
| ---------------------------------------- | -------------------------------------------------------------- |
| Module, `manifest.mf`                    | `defineModule({ id, version, dependencies, … })`               |
| `OpenIDE-Module-Public-Packages`         | `public-api.ts`, enforced by `npm run boundaries` (ADR 003)    |
| Regular, autoload, eager modules         | `activation: 'regular' \| 'autoload' \| 'eager'`               |
| `OpenIDE-Module-Provides/Requires`       | `provides`, `requires`, `recommends`                           |
| `ModuleInstall.restored()` / `closing()` | `activate`, `onShowing`, `canExit`, `deactivate`               |
| `@OnStart` work before the window system | A `StartupTask` service                                        |
| `LifecycleManager.exit()`                | `LifecycleManager.exit()`, `ExitGuard` services                |
| `NbPreferences.forModule()`              | `PreferencesService.forModule(id).get(key, default)` (signals) |
| User directory                           | `StorageService` (IndexedDB)                                   |

## Lookup and the System FileSystem

| NetBeans                                           | Meridian                                                    |
| -------------------------------------------------- | ----------------------------------------------------------- |
| `Lookup.getDefault()`, `@ServiceProvider`          | `DefaultLookup`, module `services`                          |
| `supersedes`                                       | `supersedes: ['service id']`                                |
| `Utilities.actionsGlobalContext()`                 | `GlobalContext.lookup`                                      |
| `InstanceContent`, `AbstractLookup`, `ProxyLookup` | The same names                                              |
| `LookupListener`                                   | Read `lookupSignal(Key)` in a `computed` or template        |
| `layer.xml`, System FileSystem                     | `layer: { 'Menu/File': [entries] }`, `ContributionRegistry` |
| User's layer customisations                        | `registry.overlay` (hide, show, order, add, attributes)     |

## Actions and the shell

| NetBeans                                     | Meridian                                                           |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `@ActionRegistration`, `@ActionReference`    | `defineAction({ id, category, references })`                       |
| Context-aware actions (`ContextAwareAction`) | `context: { key, cardinality }`                                    |
| Callback actions, `ActionMap`                | `defineCallbackAction`, `ViewContext.actionMap`, `GlobalActionMap` |
| `Shortcuts`, `Keymaps/<profile>`             | The same folders; Options › Keymap                                 |
| Quick Search (`SearchProvider`)              | `quickSearchProvider()` in `QuickSearch`                           |
| `StatusDisplayer`                            | `StatusDisplayer`                                                  |
| Branding modules                             | The `Branding` object                                              |

## Windows

| NetBeans                                     | Meridian                                                     |
| -------------------------------------------- | ------------------------------------------------------------ |
| `TopComponent`                               | A view component + `ViewContext`                             |
| `@TopComponent.Registration`                 | `registerViews({ id, mode, … })`                             |
| Modes, groups, roles                         | Modes, groups, roles (`Windows/Roles`)                       |
| `TopComponent.canClose()`, `writeProperties` | `canClose()`, `serializeState()`/`restoreState()`            |
| `MultiViewElement`                           | `registerMultiViewElements(...)` + `MultiViewElementContext` |
| `UndoRedo.Manager`                           | `UndoRedoManager`                                            |

## Nodes, explorer and data

| NetBeans                                                            | Meridian                                                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `AbstractNode`, `Children.Keys`, `ChildFactory`                     | `Node`, `Children.array/create`, `ChildFactory`                                     |
| `FilterNode`, `BeanNode`                                            | `FilterNode`, `BeanNode` (typed schema)                                             |
| `ExplorerManager.Provider`                                          | `ExplorerManager` in a component's `providers`                                      |
| `BeanTreeView`, `OutlineView`, `ListView`, `IconView`, `ChoiceView` | `mp-tree-view`, `mp-outline-view`, `mp-list-view`, `mp-icon-view`, `mp-choice-view` |
| `PropertySheet`, `PropertyEditor`                                   | `mp-property-sheet`, `propertyEditors()`                                            |
| Navigator panels                                                    | `navigatorPanels({ contextType })`                                                  |
| `FileObject`, `FileSystem`                                          | `ResourceObject`, `ResourceProvider`                                                |
| `DataObject`, `DataLoader`, cookies                                 | `DataObject`, `registerDataObjectFactory()`, capabilities                           |
| `SaveCookie`, `Savable`                                             | `Savable` (in the lookup while modified), `SavableRegistry`                         |

## Dialogs and services

| NetBeans                                          | Meridian                                                       |
| ------------------------------------------------- | -------------------------------------------------------------- |
| `DialogDisplayer`, `NotifyDescriptor.*`           | `DialogDisplayer.notify(new NotifyDescriptor.Confirmation(…))` |
| `DialogDescriptor`                                | `DialogDescriptor` with a component, `valid`, `accept`         |
| `WizardDescriptor`, New File wizard, `Templates/` | `WizardDescriptor`, File › New…, `registerTemplates()`         |
| `ProgressHandle`, `RequestProcessor`              | `ProgressService.createHandle()`, `TaskRunner`                 |
| `IOProvider`, `InputOutput`                       | `IOProvider.getIO()`, `out`/`err`, hyperlinks, ANSI colours    |
| `NotificationDisplayer`, exception reporter       | `NotificationService`; uncaught errors become notifications    |
| Options dialog, `OptionsPanelController`          | `registerOptionsPanels()`, `OptionsPanel`                      |
| Plugin Manager, update centres, `.nbm`            | Tools › Plugins, catalogues, Native Federation remotes         |

## What is different on purpose

- **No XML, no annotation processors.** Descriptors are TypeScript objects checked by the
  compiler; layers are plain data plus lazy `import()`s.
- **Signals everywhere.** There are no listener interfaces: read a signal where you need the
  value and it stays current.
- **Lazy by default.** A view, action body, wizard or editor's code loads when it is used; a
  test checks the startup bundles.
- **The browser is the runtime.** Persistence is IndexedDB, plugins are verified ES modules
  from allow-listed catalogues, and reserved browser shortcuts have substitutes.
