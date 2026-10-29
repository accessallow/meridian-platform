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

## Phase 1: Core

- [ ] Lookup: `LookupKey`/`capability()`, `InstanceContent`, `AbstractLookup`, `ProxyLookup`, `Lookups.*`, signal-backed `LookupResult`
- [ ] Module system: `defineModule`, `ModuleManager`, states, per-module `EnvironmentInjector`, runtime enable/disable
- [ ] Resolver: topological sort, semver ranges, provides/requires/recommends, autoload and eager, cycles, human-readable diagnostics
- [ ] Service registrations (position, supersedes, lazy), `defaultLookup()`, `injectLookup`/`lookupSignal`, `provideFromLookup`, `GlobalContext`
- [ ] Contribution registry: merged signal-backed folders, position/hidden/ref, user overlay persisted via StorageService, reset to defaults, `Lookups.forPath`
- [ ] `ContributionInspector` (debug)
- [ ] Lifecycle: `activate`/`onShowing`/`canExit`/`deactivate`, `LifecycleManager.exit()`, `beforeunload`
- [ ] `StorageService` (IndexedDB plus in-memory), logging, i18n (ICU, lazy bundles, `msg()` signal, locale switch)
- [ ] `ModuleContext` (logger, preferences, messages, injector)
- [ ] `@meridian/testing`: `createTestPlatform({ modules })`
- [ ] Each platform library exports its module descriptor, and a test checks descriptor dependencies against `package.json`
- [ ] Core coverage at least 90%, enforced by a threshold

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
