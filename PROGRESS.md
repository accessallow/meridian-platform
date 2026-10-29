# Progress

Phase checklist for Meridian Platform. The specification is `docs/spec/02-claude-code-prompt.md`
(delivery plan). A phase is done only when `npm run ci` is green and the phase is committed.

## Phase 0: Setup ✅

- [x] Verified current versions with `npm view` (2026-10-29): Angular 22.2.3, CLI 22.2.5,
      CDK 22.2.5, Native Federation 22.2.4 (supports Angular ~22.2), TypeScript 6.0.3 (7.x not
      supported by Angular 22.2), Vitest 5.0.5, Playwright 1.64.1, ESLint 10.13.0. See ADR 002.
- [x] Angular CLI multi-project workspace with npm workspaces (`projects/platform/*`, `projects/crm/*`)
- [x] Strict TypeScript with `noUncheckedIndexedAccess`, plus strict Angular templates
- [x] 15 platform library scaffolds (`@meridian/core` … `@meridian/testing`) with declared layering
- [x] `crm-studio` host app placeholder (zoneless, standalone)
- [x] ESLint 10 flat config: angular-eslint, typescript-eslint strict and stylistic type-checked,
      template accessibility, custom bans (NgModule, browser storage, deep imports, `any` without a
      reason)
- [x] Prettier
- [x] Module boundary check (dependency-cruiser plus declared-dependency check) and its fixture
      self-test
- [x] Vitest unit tests via `@angular/build:unit-test`, with v8 coverage
- [x] Playwright e2e (Chromium) with a smoke test
- [x] Typecheck and build scripts (libraries packaged in dependency order)
- [x] `npm run ci` quality gate
- [x] `CLAUDE.md`, ADRs 001–006

**Known limitations**

- `npm test` runs projects one after another (about 55 seconds). See ADR 005 for the options if it
  grows.
- There is no CI provider pipeline file yet. Any provider runs
  `npm ci && npm run e2e:install && npm run ci`.

## Phase 1: Core ✅

- [x] Lookup: `LookupKey` and interned `capability()` tokens, `InstanceContent`, `AbstractLookup`,
      `ProxyLookup`, `LookupBase`, `Lookups.fixed/singleton/empty/exclude/forPath`, and cached,
      fine-grained, signal-backed `LookupResult`s
- [x] Module system: `defineModule`, `ModuleManager` (states, a child `EnvironmentInjector` per
      module, runtime enable/disable/install/uninstall, plan previews, disable guards, serialised changes,
      persisted user choices, rollback on activation failure)
- [x] Resolver: topological order, semver ranges, provides/requires/recommends, autoload and eager,
      friends, cycles, duplicate ids, and human-readable diagnostics with chained reasons
- [x] Services (`position`, `supersedes`, lazy creation in the module injector), `DefaultLookup`,
      `defaultLookup()`, `injectLookup`, `lookupSignal`, `provideFromLookup`, `GlobalContext`
- [x] Contribution registry: merged, signal-backed folders with position, hidden and ref; lazy, cached
      instances; a user overlay (hide/show/order/add/remove/attrs) persisted through StorageService, with
      reset to defaults; `Lookups.forPath` with `instanceOf`
- [x] `ContributionInspector` component (registered as a debug view in Phase 3)
- [x] Lifecycle: `activate`/`onShowing`/`canExit`/`deactivate`, `LifecycleManager.exit()`,
      `ExitGuard`, `beforeunload` guard
- [x] `StorageService` (IndexedDB and memory), `LogService`, i18n (built-in ICU, lazy bundles,
      `msg()` plus `I18nService.text()` signals, runtime locale switch, overrides, `mpMessage` pipe),
      `Preferences`
- [x] `ModuleContext` (logger, preferences, messages, injector, lookup)
- [x] `MeridianPlatform` with `provideMeridianPlatform()` and `start()` (progress reports and a startup
      report)
- [x] `@meridian/testing`: `createTestPlatform({ modules })` and `expectDescriptorMatchesPackage`
- [x] Every platform library exports its module descriptor. A spec per library checks it against
      `package.json`, and the shell spec boots the shell on its dependencies.
- [x] Core coverage 98.4% statements, 93.4% branches, 97.8% functions, 99.6% lines. A 90% threshold is
      enforced in `angular.json`.
- [x] ADR 007 (core API refinements)

**Known limitations**

- Platform library descriptors carry only identity, version and dependencies. Each later phase adds
  its library's activation type, services and layer.
- `ContributionInspector` exists as a component, but nothing opens it until the window system can host
  views (Phase 3).
- Browser exits run only the synchronous `ExitGuard.hasUnsavedChanges()` check (`beforeunload` cannot
  await). Modules' `deactivate` is not called on tab close.

## Phase 2: Actions and shell skeleton

- [ ] Action registry, context-aware actions, callback actions and ActionMap
- [ ] Keybindings (profiles, chords, scopes) and presenters
- [ ] Menubar (CDK Menu), toolbars, status bar
- [ ] Quick Search and the command palette

## Phase 3: Window system

- [ ] Views and `ViewContext`, modes, split layout, sliding sides, floating panels, maximise
- [ ] Drag and drop docking with drop indicators, tab context menus, editor tabs
- [ ] Groups, roles, persistence, Reset Windows
- [ ] Activation and focus tracking, keyboard operation, ARIA; Playwright docking tests

## Phase 4: Nodes and Explorer

- [ ] Node API, `ChildFactory`, `FilterNode`, `BeanNode`
- [ ] `ExplorerManager`, `explorerLookup`, tree/outline/list/icon/choice views
- [ ] Property sheet and property editor registry, Properties view, Navigator

## Phase 5: Dialogs, wizards, progress, output and notifications

- [ ] `DialogDisplayer`, `NotifyDescriptor`, `DialogDescriptor`
- [ ] Wizard framework and the New… (Templates) infrastructure
- [ ] `ProgressService` and `TaskRunner`
- [ ] Output window (`IOProvider`)
- [ ] Notifications and the notification centre; status bar integration

## Phase 6: Resources

- [ ] `ResourceProvider` (memory and IndexedDB), MIME resolution
- [ ] DataObject factories and capabilities, MultiView
- [ ] `SavableRegistry`, Save/Save All, save prompts, `UndoRedoManager`

## Phase 7: Options, preferences, branding and theming

- [ ] Options dialog (categories, search, Apply/OK/Cancel transaction), `Preferences.forModule`
- [ ] Appearance, Keymap and General panels
- [ ] Branding overlay, design tokens, light and dark themes, density, high-contrast check

## Phase 8: Plugins

- [ ] Install and re-verify Native Federation (ADR 004)
- [ ] Plugin catalogue (allow-list, integrity), federation loader, shared singletons
- [ ] Plugin Manager (Available, Installed, Updates; resolution preview; licences; persistence)
- [ ] `docs/guide/security.md`

## Phase 9: CRM Studio

- [ ] `crm.model`, `crm.data.memory`, `crm.data.rest`, `crm.explorer`, `crm.editor`, `crm.navigator`, `crm.actions`, `crm.branding`
- [ ] Remote `crm.reports` plugin and the eager `crm.reports.navigatorbridge`
- [ ] Deterministic seed data (200 customers, 1,500 orders, 60 products)
- [ ] E2E tests for every demo, README commands, `docs/guide/tour.md`

## Phase 10: Documentation and polish

- [ ] `docs/guide/`: Getting Started, Your First Module, Lookup in Depth, Window System, Nodes and Explorer, Actions, Writing a Plugin, Branding, and the NetBeans → Meridian mapping
- [ ] axe accessibility pass in Playwright
- [ ] Performance: startup under 2 seconds, 10k-node tree virtualisation, lazy-chunk test
- [ ] Final cleanup and summary
