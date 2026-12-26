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
- The CI pipeline file came later (`.github/workflows/ci.yml`, see the follow-ups).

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

## Phase 2: Actions and shell skeleton ✅

- [x] `@meridian/actions`:
  - [x] `defineAction` / `defineCallbackAction` and `registerActions` (registry entries, menu and
        toolbar links, default keys).
  - [x] `ActionService`, with live enablement from `GlobalContext` and cardinality `one`/`many`/`any`,
        `enabledWhen`, toggles, and lazy `perform` in the module's injection context.
  - [x] `ActionMap` and `GlobalActionMap`.
  - [x] The 13 built-in callback actions (Cut, Copy, Paste, Delete, Rename, Find, Undo, Redo, Save,
        Save All, Close, Select All, Refresh) with their menu, toolbar and key entries.
- [x] Key bindings:
  - [x] `Shortcuts` plus `Keymaps/<profile>` ("Meridian Default", "Eclipse-like"), with a persisted
        profile choice.
  - [x] Chords with a status bar prompt.
  - [x] Scope precedence (focused view, then `mpKeyScope`, then global) and conflict resolution.
  - [x] Text-field handling and the browser-reserved list (`docs/guide/keyboard.md`).
- [x] Presenters:
  - [x] `ActionMenu` on the CDK menu, with mnemonics, shortcuts, checkboxes, submenus and dynamic
        `menuItems()` submenus.
  - [x] `ActionToolbar` (roving tabindex, toggles, dropdowns, custom presenters).
  - [x] Context menus (`ContextMenuService`, `mpContextMenu`).
- [x] Quick Search:
  - [x] Providers in the `QuickSearch` folder, with a built-in actions provider.
  - [x] Fuzzy matching.
- [x] `@meridian/shell`:
  - [x] `bootstrapMeridian` and `provideMeridianShell`.
  - [x] The splash screen and startup sequence.
  - [x] The menu bar (Alt mnemonics, F10).
  - [x] The toolbar area, with show/hide and reset persisted in the overlay.
  - [x] The status bar (StatusDisplayer and contributed widgets).
  - [x] The Quick Search box (Ctrl+I).
  - [x] The command palette (Ctrl+Shift+P) and Keyboard Shortcuts (Ctrl+K Ctrl+S).
  - [x] Exit.
  - [x] The global error handler.
- [x] `@meridian/ui` first subset: design tokens (light and dark), `Icon` with a registry-backed icon
      set, `Button` and `IconButton`.
- [x] Core additions: `StatusDisplayer`, `ContributionOutlet`, `mergeLayers`, `ModuleManager.injectorFor`.
- [x] CRM Studio boots through `bootstrapMeridian`. Playwright covers menus, keyboard operation, Quick
      Search, the palette, chords and toolbar persistence across reloads.
- [x] Coverage thresholds: actions and ui at 90% (actions is at 96% statements, ui at 100%); shell at
      90/85/85/90 (it is at 94% statements).
- [x] ADR 008, `docs/guide/keyboard.md`

**Known limitations**

- The Options › Keymap editor comes with Phase 7 (done).
- The "Customize Toolbars" dialog needs `@meridian/dialogs` (done in Phase 7).
- "Unexpected exception" errors appear in the log and the status bar. The notification balloon
  comes with Phase 5.
- Context menus built from `Node.actions()` and `Loaders/<mime>/Actions` arrive with nodes
  (Phase 4) and resources (Phase 6). The generic `mpContextMenu` is in place.
- The Quick Search provider for options arrives in Phase 7 (done; open views: done in Phase 3).
- The workspace was a placeholder until the window system (done in Phase 3).

## Phase 3: Window system ✅

- [x] Pure, immutable layout model:
  - [x] A split tree with weights and the standard modes (editor, explorer, navigator, properties,
        output); defaults built from mode areas, and modules' modes added later.
  - [x] Sliding sides and floating windows.
  - [x] Split, move, minimise, float, dock, maximise and resize, with persisted-data validation.
- [x] Views:
  - [x] `registerView(s)` (`Windows/Views` plus a Window-menu open action).
  - [x] `ViewContext` (title, icon, tooltip, dirty, lookup content, `ActionMap`, `undoRedo`,
        activated nodes, `requestActive`, `close`) and the optional `ViewLifecycle` hooks.
  - [x] Singleton, keyed and cloned instances; persistence `always`, `onlyOpened` and `never`.
- [x] `WindowManager`:
  - [x] Lazy component creation in the module injector; components survive moves.
  - [x] Activation feeding `GlobalContext`, a one-shot focus request, and an MRU order.
  - [x] `canClose`; closing a module's views when it is disabled (with a veto).
  - [x] Window groups, roles with their own layouts, Reset Windows.
  - [x] Debounced persistence per role, restored at startup.
- [x] Docking area:
  - [x] Tabs follow the WAI-ARIA tabs pattern (arrows, Home and End, Enter, Alt+Shift+arrows to
        reorder), with double-click to maximise and middle-click to close.
  - [x] The tab context menu (Close, Close Others, Close All, Close Document Windows, Maximize,
        Minimize, Float or Dock, Move To, Split, Clone).
  - [x] Editor modes show modified markers and a documents dropdown.
  - [x] CDK drag and drop: reorder, move between modes, and split on any edge, with a drop
        indicator.
  - [x] Keyboard-accessible splitters.
  - [x] Sliding side bars with slide-in panels.
  - [x] Floating windows that can be dragged and resized, with persisted bounds.
- [x] Window menu: Close All/Other Documents, Maximize (`Shift+Escape`), Minimize, Float, Dock,
      Next/Previous Window (`Ctrl+F6`), Layouts (roles), Reset Windows. Quick Search covers windows.
- [x] Shell integration: the workspace and layout restore at startup. Debug mode adds the
      Contribution Inspector view (Tools menu).
- [x] CRM Studio: the `crm.studio` module with the Welcome document.
- [x] Tests:
  - [x] 75 windows unit tests (layout 98% statements; library 94% statements, 85% branches;
        thresholds 90/80/90/90).
  - [x] 8 Playwright docking tests (drag to split and move, splitter keys, maximise, minimise and
        slide-in, float and drag, persistence across reload, Reset Windows, Ctrl+F6 and
        Ctrl+Alt+W).
- [x] ADR 009, keyboard guide updated

**Known limitations**

- Floating windows resize with the mouse only (native CSS resize); keyboard users can Dock them
  from the tab menu (keyboard move and resize came in a follow-up, ADR 021).
- Minimised views slide in on click, not on hover (hover came in a follow-up, ADR 023).
- There is no real pop-out window (Window Management API) yet. Deferred on purpose: see
  ADR 026.
- Splitter accessible names use node ids ("Resize editor"). Friendlier mode names come with
  Phase 7's i18n pass.

## Phase 4: Nodes and Explorer ✅

- [x] `@meridian/nodes`:
  - [x] `Node` with signal presentation (name, display name, HTML display name, icon,
        description), lookup, children, actions, preferred action, property sets, rename,
        destroy, copy/cut, clipboard data and drop handlers. Every method has a default; options
        or overrides configure it.
  - [x] `Children.LEAF`, `Children.array`, and `Children.create(ChildFactory, { async })`.
        Factories return arrays, promises or streams; refreshes abort stale requests and reuse
        nodes by key; errors are exposed.
  - [x] `FilterNode` (shared signals, delegation, filtered and wrapped children, drop index
        mapping) and `BeanNode` (typed schema, categories, validation, immutable edits, the bean
        in the lookup).
  - [x] `property()`/`propertySet()`, `ActionRef` and `NodeClipboard`.
- [x] Core `LookupProvider`; view lookups now merge the lookups of activated nodes.
- [x] `@meridian/explorer`:
  - [x] `ExplorerManager` (root, explored context, selection with vetoes) and `explorerLookup`.
        Inside a view it feeds the activated nodes and handles Delete, Rename, Copy, Cut, Paste,
        Refresh and Select All.
  - [x] `mp-tree-view`: virtual scrolling, async children with "Please wait…", the WAI-ARIA
        tree keyboard model, Shift/Ctrl multi-select, type-ahead, in-place rename, context menus
        from node actions, preferred action, and drag and drop into and between nodes.
  - [x] `mp-outline-view` (tree-grid with property columns, sortable), `mp-list-view` (explore
        into and back), `mp-icon-view` (2-D keyboard grid), `mp-choice-view`.
  - [x] `mp-property-sheet`: categories or alphabetical, a description area, read-only and hidden
        properties, multi-node editing with mixed values, errors, and the `PropertyEditors`
        registry with string, number, boolean, enum, date and colour editors plus custom editor
        dialogs.
  - [x] Standard Properties and Navigator views (`Navigator/Panels` by context type). Both keep
        their content while they are active.
- [x] CRM Studio installs the nodes and explorer modules, with sample views (Window › Sample
      Explorer, Sample Table) until Phase 9.
- [x] Tests:
  - [x] 29 nodes unit tests (99% statements, 92% branches; thresholds 90 on every metric).
  - [x] 46 explorer unit tests (95% statements, 88% branches; thresholds 90/80/90/90).
  - [x] 6 Playwright explorer tests: keyboard navigation, Properties follow and edit, F2 rename
        and context-menu delete, drag and drop plus copy and paste, async loading and 10,000-row
        virtualisation, outline sorting.
- [x] ADR 010, CLAUDE.md section

**Known limitations**

- Delete does not ask for confirmation yet (done in Phase 5).
- Tree expansion is not persisted across reloads (done in a follow-up, ADR 019).
- Outline view cells are read-only; values are edited in the property sheet.
- Rows have a fixed height.
- The icon view is not virtualised (done in a follow-up, ADR 020).

## Phase 5: Dialogs, wizards, progress, output and notifications ✅

- [x] `@meridian/dialogs`:
  - [x] `DialogDisplayer.notify()` with `NotifyDescriptor.Message`, `.Confirmation` and
        `.InputLine` (validated), standard and custom options, and a notification line.
  - [x] `DialogDescriptor`: a lazy custom component, "OK enabled only when valid", and an
        `accept` step that keeps the dialog open on failure.
  - [x] CDK dialogs: `dialog`/`alertdialog`, focus trapped and restored, Enter for the default
        button, Escape to close.
  - [x] `WizardDescriptor`: a branching panel list, a steps side bar, Back, Next, Finish and
        Cancel, per-panel validation and contexts, nested wizards, and an async finish with
        progress, errors and cancellation.
  - [x] `Wizards` and `Templates/<category>` registration, and `WizardService`.
  - [x] File › New… (`Ctrl+Alt+N`): Choose Template, then the template's own panels.
- [x] `@meridian/progress`:
  - [x] `ProgressService` and `ProgressHandle` (determinate and indeterminate, cancellable via
        `AbortSignal`, `run()`).
  - [x] The status bar indicator and its popup listing every running task, each with Cancel.
  - [x] `TaskRunner` (concurrency, throttling, delays, cancellation, debounced scheduled tasks).
  - [x] `runInWorker`.
- [x] `@meridian/output`:
  - [x] `IOProvider.getIO()` with `out` and `err` writers, hyperlinks (with an important flag)
        and an ANSI colour subset.
  - [x] The Output window: named tabs, Clear, Wrap Lines, Close Tab, Find (`Ctrl+F`, with
        next/previous and highlights), and stick-to-bottom scrolling.
- [x] `@meridian/notifications`:
  - [x] Notifications with category, priority, actions and details.
  - [x] Balloons that pause while hovered or focused.
  - [x] The bell with an unread count, and the notification centre (history, details, remove,
        Clear All); View › Notifications.
  - [x] Uncaught errors become "Unexpected exception" notifications.
- [x] Explorer: Delete asks for confirmation (Yes/No).
- [x] CRM Studio samples, until Phase 9:
  - [x] File › New… › CRM Samples › Sample Account: a branching wizard.
  - [x] Tools › Samples: Run Sample Task (progress, Output, notification), Count Primes in a
        Worker, Throw an Error.
  - [x] The Output window is installed.
- [x] Tests:
  - [x] Unit tests: dialogs 14 (96% statements, 86% branches), progress 13 (96%, 91%), output
        11 (97%, 93%) and notifications 7 (99%, 97%). Thresholds 90/80/90/90,
        90/85/90/90, 90/85/90/90 and 90 on every metric.
  - [x] Explorer delete confirmation, and the app's samples.
  - [x] 7 new Playwright tests, and the explorer delete test answers the confirmation:
    - [x] the branching New wizard, end to end;
    - [x] `Ctrl+Alt+N` and Escape with focus restore;
    - [x] the Delete confirmation;
    - [x] a task with progress, output, Find and a notification;
    - [x] cancelling from the task list;
    - [x] a Web Worker;
    - [x] the exception notification.
- [x] ADR 011, CLAUDE.md section, keyboard guide

**Known limitations**

- The Output window does not virtualise lines (done in a follow-up, ADR 020). It keeps the last
  10,000 lines.
- `runInWorker` functions must be self-contained, and a CSP must allow `worker-src blob:`.
- Balloons and popups render inside the status bar widgets, so an application without the
  shell's status bar gets no balloons (notifications are still recorded).
- The notification history is not persisted across reloads (done in a follow-up, ADR 020).
- The "Customize Toolbars" dialog is still to come (done in Phase 7).
- Dialog buttons have no mnemonics (done in a follow-up, ADR 020).

## Phase 6: Resources ✅

- [x] `ResourceProvider` (async, path-based, REST mapping documented), `MemoryResourceProvider`
      and `StorageResourceProvider` (IndexedDB through `StorageService`), `ResourceSystem` with
      live, identity-stable `ResourceObject`s
- [x] MIME resolution from the `MIMEResolvers` folder (suffixes, extensions, icons) and the MIME
      chain
- [x] DataObjects: `Loaders/<mime>/Factories`, `DataObjects.find()`, shared text model,
      `Openable`/`Editable`/`Closable`/`Renameable`/`Savable` (while modified) and the node
      delegate in the lookup
- [x] `DataNode`: live folder children, rename, delete, move and copy by drag or paste,
      properties, `Loaders/<mime>/Actions`
- [x] MultiView: `Editors/<mime>/MultiView` elements, the `meridian.document` editor (tablist,
      element toolbars, per-element undo, dirty marker, Save, close prompt, restore by path),
      and the built-in Source element (merged typing undo, Wrap Lines, Format JSON)
- [x] `SavableRegistry`: Save and Save All, Save/Discard/Cancel prompts, the exit guard and the
      browser unload prompt
- [x] `UndoRedoManager`: limits, compound edits, merging, history, re-entrancy-safe
- [x] Files view (Window › Files) and New… › Other templates (text, JSON, Markdown, folder)
- [x] CRM Studio installs the resources module with sample files
- [x] Tests:
  - [x] 22 unit tests (97% statements, 88% branches; thresholds 90/80/90/90).
  - [x] 4 Playwright tests: edit, undo and redo, Ctrl+S and persistence across reloads; the
        close prompt; a JSON file from New… with Format and Save All; rename with the editor
        following.
- [x] ADR 012, CLAUDE.md section

**Known limitations**

- Undo history lives with the editor. Undo after Save does not return to "unmodified" (fixed in
  a follow-up, ADR 021).
- A layout restored after a file was renamed cannot find the old path (fixed in a follow-up,
  ADR 021).
- Files are text only. The storage-backed provider loads the whole tree at first use.
- The Source element is a plain text area (no syntax highlighting; highlighting came in a
  follow-up, ADR 025).

## Phase 7: Options, preferences, branding and theming ✅

- [x] `@meridian/options`:
  - [x] `registerOptionsCategories`/`registerOptionsPanels` (`Options/*`) with keywords, and
        panels as `OptionsPanel` controllers.
  - [x] The Options dialog (categories, panel tabs, search, an Apply/OK/Cancel transaction
        with validity and errors) from Tools › Options (`Ctrl+Alt+S`) and Quick Search.
  - [x] Appearance (theme, density, font size, high contrast), Keymap (profile, recorded
        shortcuts, conflicts, Restore Defaults) and General (language, Ask before deleting).
- [x] `PreferencesService.forModule` (from Phase 1) backs every option.
- [x] Theming: tokens as data, `ThemeService`, `ThemeStyles` applying theme, density, contrast
      and font size; high-contrast light and dark themes; `checkContrast()` (WCAG 2.2 AA) tested
      on every theme and on CRM's branded tokens.
- [x] Branding: name, version, tagline, messages, icons, splash image, favicon and tokens; Help ›
      About. CRM Studio's `branding.ts` (logo, teal accent, two string overrides).
- [x] View › Customize Toolbars (show, hide and reorder toolbars and buttons, persisted in the
      overlay).
- [x] Tests:
  - [x] Unit tests: options 8 (98% statements, 88% branches; thresholds 90/80/90/90), ui 13
        (100% statements), shell 31, app 9.
  - [x] 6 Playwright tests: theme, density, contrast and font size across reloads; search,
        Cancel and Quick Search; recording a shortcut; turning off the delete confirmation;
        Customize Toolbars across reloads; the CRM branding.
- [x] ADR 013, CLAUDE.md section, keyboard guide

**Known limitations**

- The default themes' control borders are below 3:1 (WCAG 1.4.11); high contrast meets it
  (fixed in a follow-up, ADR 018).
- The Keymap editor records single keystrokes, not chords (chords came in a follow-up, ADR 024).
- Only English message bundles exist.
- Branding icons are a registry layer added after startup; a plugin enabled later could override
  them.

## Phase 8: Plugins ✅

- [x] Native Federation 22.2.4 re-verified and installed (ADR 004, ADR 014). CRM Studio is a
      dynamic host; `projects/crm/plugin-reports` (`crm.reports`) is a separately built remote.
      Angular, the CDK, RxJS and `@meridian/*` are shared singletons, with integrity hashes for
      the chunks.
- [x] Catalogue: validation, same-origin remote entries, SRI integrity of the remote entry
      checked before loading, descriptor id and version checked
- [x] `PluginService`: allow-listed catalogues (`PLUGIN_CATALOGS`, now in core), dependency
      plan (missing, conflicts, cycles), install, uninstall, enable, disable, update without a
      reload, persistence, restore at startup through the new core `StartupTask`
- [x] Plugin Manager (Tools › Plugins): Available, Installed and Updates tabs, and an install
      wizard with the resolution preview and the licence step
- [x] `tools/plugin-server.mjs` (catalogue with live integrity hashes), `npm start` runs it with
      the dev server, and Playwright starts both
- [x] `docs/guide/security.md`
- [x] Tests:
  - [x] 10 plugins unit tests (92% statements, 84% branches; thresholds 90/80/90/90).
  - [x] A Playwright test installs the real remote, renders its view in the host, disables,
        enables, reloads (the plugin loads again) and uninstalls.
- [x] ADR 014, CLAUDE.md section

**Known limitations**

- The catalogue's dependencies are trusted for the preview; the descriptor's are checked only by
  the module resolver after loading.
- Uninstalling does not unload evaluated JavaScript until the page reloads.
- No catalogue signatures; integrity hashes prove that the files match, not who published them.
- `crm.reports` is a minimal plugin until Phase 9 adds the dashboard, options, role and
  Insights element.

## Phase 9: CRM Studio ✅

- [x] `crm.model` (autoload, API only), `crm.data.memory`, `crm.data.rest` (disabled; supersedes
      live), `crm.explorer`, `crm.editor`, `crm.navigator`, `crm.actions`, `crm.branding`
- [x] Remote `crm.reports` plugin (Sales Dashboard with SVG charts, Reports menu, options panel,
      `reports` role, Insights element) and the eager `crm.reports.navigatorbridge`
- [x] Deterministic seed data (200 customers, 1,500 orders, 60 products)
- [x] The Plugin Manager's Installed tab lists the application's own modules
- [x] Tests:
  - [x] Unit tests: model 4 (100%), data-memory 2, data-rest 3 (98%), descriptor checks for
        every CRM library.
  - [x] 9 Playwright tests, one per demo: explorer and outline; editor with Form, undo, Save and
        the explorer following; Navigator plus single and multi-select Properties; order drag and
        drop; the New Customer wizard and Delete; Export to CSV; Quick Search; the REST swap; the
        reports plugin with its dashboard, Insights, options, role and bridge.
- [x] README commands, `docs/guide/tour.md`, ADR 015

**Known limitations**

- The CRM UI libraries are covered by end-to-end tests, not unit-test thresholds.
- A customer document is a copy of the repository entry, refreshed when it is reopened without
  unsaved changes.
- The REST data source is an in-page mock server.

## Phase 10: Documentation and polish ✅

- [x] `docs/guide/`: Getting Started, Your First Module, Lookup in Depth, the Window System,
      Nodes and Explorer, Actions, Writing a Plugin, Branding, and the NetBeans → Meridian
      mapping (plus the existing keyboard, security and tour guides)
- [x] axe accessibility pass in Playwright (WCAG 2.2 A and AA) over the workbench in light and
      dark, the dialogs, the Plugin Manager, the Output window and the notification centre
- [x] Performance: startup under 2 seconds with every CRM module, 10,000-node virtualisation
      (`e2e/explorer.spec.ts`), and a lazy-chunk test of the startup scripts
- [x] Storage falls back to memory when IndexedDB does not answer, instead of hanging at
      "Loading settings…"
- [x] Button hover and pressed states keep their own background
- [x] ADR 016, final cleanup and summary

**Known limitations**

- The performance limits are checked against the development server.
- axe checks representative screens, not every state of every view.

## Follow-up: a richer Sales Dashboard ✅

- [x] Charts with a value axis, month labels, values on the horizontal bars, and tooltips on
      hover and focus
- [x] Key-figure tiles (revenue, orders, average order, open orders) with the change from the
      previous period
- [x] A period picker on the dashboard (3 to 36 months), sharing the Options › Reports setting,
      and a revenue-by-country chart
- [x] Clicking or pressing `Enter` on a month, status or country lists its orders; a top
      customer opens in its editor
- [x] Seed orders fall in the three years up to today, never later
- [x] Unit tests for the plugin (11: sales figures, the chart, the dashboard) and the e2e test
      extended with the new interactions and an axe check of the dashboard

**Known limitations**

- Data stored by an earlier version still has orders dated after today. The dashboard ignores
  them; clearing the site data reseeds the sample.
- The current month is partial, so comparisons with the previous period lean low early in a
  month.

## Follow-up: consistent context menus ✅

- [x] Every node's context menu ends with the standard actions that apply to it: Cut, Copy,
      Paste, Delete, Rename, Refresh and Properties, each shown once (ADR 017)
- [x] `Node.refresh()` and the `refresh` option; the CRM folders reload the repository
- [x] CRM: orders get Open Customer (`Crm/Order/Actions`), the Customers folder New Customer…
      (`Crm/Customers/Actions`); customers lose the duplicate Open and Delete items; orders,
      customers and products can be copied
- [x] Tests: NodeActions and `Node.refresh` unit tests, and an e2e test that right-clicks every
      kind of CRM item, cuts and pastes an order and opens its customer

**Known limitations**

- A node that supports nothing still has no context menu.

## Follow-up: control contrast, tree expansion and CI ✅

- [x] `color-control-border` (3:1 in every theme) on fields, selects, buttons and the Quick
      Search box; `color-border` stays for dividers. `checkContrast` checks it (ADR 018)
- [x] `ViewContext.persistPart`: components inside a view keep state with the layout
- [x] Tree and outline views remember their expanded nodes across reloads (ADR 019)
- [x] `.github/workflows/ci.yml` runs `npm run ci` on pushes to main and pull requests, and
      keeps the Playwright report and coverage

**Known limitations**

- Expanded nodes are matched by name, so a renamed node came back collapsed (fixed in a
  follow-up, ADR 028).
- Native checkboxes and radio buttons keep the browser's rendering (themed in a follow-up,
  ADR 028).
- The workflow has not run on GitHub yet (the repository has no remote). It targets
  `ubuntu-latest` with Node 24.

## Follow-up: large lists, notification history and dialog mnemonics ✅

- [x] `VirtualViewport` moved to `@meridian/ui`; it can count lines of several items
- [x] The icon view renders only the visible lines of fixed-size tiles (10,000 nodes tested)
- [x] The Output window renders only the visible lines; with Word Wrap, all lines stay in the
      DOM with `content-visibility: auto`
- [x] The notification centre keeps its history across reloads, without balloons or actions
- [x] Dialog, wizard and Options buttons press on `Alt` and their underlined letter (Yes, No,
      Back, Next, Finish, Save, Discard, Apply); Alt keys stay in the modal dialog

**Known limitations**

- With Word Wrap, the Output window still creates every line's elements; the browser only
  skips laying out and painting those out of view.
- Icon view labels show two lines at most; the full name is in the DOM and the accessible name.
- Notifications from an earlier session have no action buttons.
- OK and Cancel have no letters: Enter and Escape press them.

## Follow-up: undo to saved, renamed files in layouts, keyboard floating windows ✅

- [x] A DataObject is unmodified again when its text gets back to the last saved text (Undo,
      or typing it back); edits made while saving stay unsaved
- [x] Document editors save their file's current path, so a reload after a rename or move
      reopens the right file; a new file under the old name gets an editor of its own
- [x] Floating windows have a Move or Resize button: arrow keys move, Shift and arrow keys
      resize, Ctrl for single pixels, within the docking area, announced to screen readers

**Known limitations**

- A DataObject keeps a copy of its saved text to compare with.
- After a reload, a background editor tab that was never shown is taken to belong to the file
  at its old path until it is first shown (fixed in a follow-up, ADR 028).

## Follow-up: a two-pane Contribution Inspector ✅

- [x] Folders on the left with counts and keyboard navigation; the selected folder's entries on
      the right with a sticky header, contributor chips and readable attributes (ADR 022)
- [x] Themed with the design tokens (light, dark, high contrast); an axe check in both themes

**Known limitations**

- `checkContrast` does not check muted text on the selection colour (added in a follow-up,
  ADR 028).

## Follow-up: minimised views on hover ✅

- [x] Resting the mouse on a minimised view's button slides it in without activating it; it
      slides out when the pointer leaves, unless clicked or focused (ADR 023)

## Follow-up: two-step shortcuts in the Keymap editor ✅

- [x] A second key within two seconds records a chord; Enter, Tab, Escape or leaving the field
      keep one key; a live region prompts for the second key (ADR 024)
- [x] Shortcuts that are the first step of another are flagged as overlapping

## Follow-up: syntax highlighting ✅

- [x] Tokenizers registered per MIME type (`registerHighlighters`), found along the MIME chain;
      JSON, XML and Markdown built in (ADR 025)
- [x] A coloured copy under the text area, so editing stays native; syntax colours are theme
      tokens checked at 4.5:1

**Known limitations**

- Texts over 200,000 characters are shown plain. No folding, bracket matching or completion.

## Follow-up: Tab indents in the Source editor ✅

- [x] Tab and Shift+Tab indent and outdent the line or the selected lines, in the file's own
      indent; Escape, then Tab, leaves the editor; the field's undo history is kept (ADR 027)

## Follow-up: restored tabs, renamed nodes, themed check boxes ✅

- [x] Renaming an expanded tree node saves the tree's expansion under the new name (ADR 028)
- [x] Restored tabs show the title, tooltip and icon they had, before their components exist;
      `WindowManager.savedState()` reads an unshown view's state
- [x] Document editors restored with the layout are bound to their files: opening the file shows
      its editor, a new file under the old path gets its own, and renames are followed and saved
- [x] Check boxes and radio buttons drawn from the theme tokens, with the system's controls under
      forced colours
- [x] `checkContrast` checks secondary text on the selection colour; the dark theme's is lighter

**Known limitations**

- A file moved while its editor is in the background creates that editor's component then.
- Saved tab titles are in the language they were shown in until the view is created.

## Follow-up: one height for every field ✅

- [x] Text, number, date and select fields size from the border box, so a form's fields are one
      height (ADR 029). The customer form had three heights before.

## Follow-up: the Brain Book teaches with CRM Studio ✅

- [x] Every chapter takes a part of CRM Studio the reader can click, then quotes its source.
      The separate Lighthouse sample (`docs/brain-book/lighthouse/`) is gone.
- [x] Listings are pulled from `projects/crm/` and `e2e/` at build time (`npm run book`).
      `npm run book:check`, now a CI step, fails when `index.html` is stale or an anchor is gone.
- [x] A unit test of Export to CSV (selection, Output, notification), which chapter 12 quotes
- [x] New screenshots: the Delete confirmation, the outline table with Properties and Navigator,
      the live REST swap and the Reports options page
- [x] Images fit the column on phones when `index.html` is opened directly

## Follow-up: the Brain Book's Big Picture ✅

- [x] A poster before chapter 1 (`src/15-big-picture.html`): every platform library and CRM
      module as a tower, with the dependency rule, which modules the shell brings and which the
      app adds, and each box linking to its chapter
- [x] "Three wires": how CRM modules talk through Lookup, the Layer and the global context
- [x] The six boot steps, and a "where does my code go?" table

## Mission Control (branch `feat/mission-control`)

The showcase application, a satellite operations console in `projects/mission/*`. The plan is
`docs/mission-control/00-plan.md`; its phases (M0–M6) and checklists are in
`docs/mission-control/progress.md`.

## Suggested next steps

- A real pop-out window, once overlays, observers and key bindings work per window (ADR 026).
- Collaborative editing of documents (CRDTs over the `ResourceProvider` interface).
- A visual graph library like the NetBeans Visual Library.
- Signed plugin catalogues, and a code editor component for the Source element.
- More locales for the message bundles.
