# ADR 008: Actions, key bindings and the shell skeleton

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Phase 2 builds the specification's section 4 (actions) and the first part of section 12 (the shell):
the action registry, context-aware and callback actions, presenters, key bindings, Quick Search, the
command palette, the menu bar, toolbars, the status bar and `bootstrapMeridian`. Several details were
open, and two collided with how the Angular CDK works.

## Decision

### Actions

- `defineAction()` and `defineCallbackAction()` return plain definitions. `registerActions(...)`
  turns them into layer entries, the `@ActionRegistration` / `@ActionReference` equivalent: the
  action itself in `Actions/<category>/<id>`, a link in every referenced menu or toolbar folder, and
  its default keys in `Shortcuts`. Labels and icons are entry attributes, so menus render without
  running action code.
- **Laziness lives inside `perform`.** A definition is small metadata plus small functions. Heavy
  code is imported inside `perform`, so it loads on first use.
- **Cardinality.** `one` means exactly one context object, `many` one or more, and `any` zero or more.
  A context-aware action without a `context` is always enabled, unless `enabledWhen` says otherwise.
- `enabledWhen`, `checked` and `menuItems` run in the contributing module's injection context, so they
  can `inject()`. A throwing predicate counts as `false` and is logged once. `perform` also runs
  there. Its failures go to Angular's `ErrorHandler`.
- **Callback actions.** A view puts an `ActionMap` in its lookup. `GlobalActionMap` holds
  application-wide fallbacks (Save All will register there). An action is enabled while a handler for
  its key exists and reports itself enabled.

### Presenters

- Menus, toolbar dropdowns and context menus are one `ActionMenu` component on the CDK menu. Toolbars
  follow the WAI-ARIA toolbar pattern, with one tab stop and arrow keys.
- **Dynamic submenus are data, not components.** The CDK menu's keyboard navigation only covers items
  declared in its own template, so a presenter component rendered inside a menu would be clickable but
  unreachable by keyboard. An action with `menuItems()` therefore becomes a submenu of those items
  (NetBeans `DynamicMenuContent`). Custom presenter _components_ are supported on toolbars, where
  `data-mp-toolbar-item` brings their elements into arrow-key navigation.
- **Clicking an open submenu's item keeps it open.** The CDK opens submenus on hover and toggles them
  on click, so a click right after hovering closed the submenu. `ActionMenu` reopens it, as desktop
  menus do.
- **A diagonal move reaches a submenu.** On the way from an item to its submenu the pointer crosses
  other items, and the CDK closed the submenu at the first of them. `SubmenuAim` keeps it open while
  the pointer heads for it, and lets go when it turns away or rests for 250 ms. The CDK's own menu aim
  was not enough: it loses the open submenu when items have elements in them, as ours do, and a slow
  move outlasts its fixed delay.
- Folder submenus with no items are not shown.

### Key bindings

- The effective bindings are the `Shortcuts` folder overlaid by `Keymaps/<profile>`, matched by entry
  id. `keys: ''` removes a binding. The profile is the `keymap` preference of `meridian.actions`.
- Strokes are canonical (`Ctrl+Alt+Shift+Meta+Key`), and letters and digits match by physical key.
  `Mod` is the platform's command key.
- **Precedence.** A focused view handles first (`preventDefault` stops global handling). Then the
  innermost `mpKeyScope` around the focus, then global bindings. Among equal candidates, the
  registration made last wins, unless only another one's action is enabled.
- Chords wait 3 seconds and say so in the status bar. Text fields keep plain keys and text-editing
  shortcuts. Browser-reserved strokes are ignored with a warning, and `docs/guide/keyboard.md` lists
  the substitutes.
- The Options › Keymap editor is part of Phase 7 (options).

### Quick Search

- Providers are `QuickSearch` entries with `instanceOf: 'meridian.QuickSearchProvider'`. An entry may
  produce a provider object or a provider class. A class is created once, in its module's injector.
- The built-in actions provider searches enabled actions by label and keywords, and is lazily loaded.
  Providers for open views and options panels come with Phases 3 and 7. The command palette is the
  same search restricted to actions, or, in shortcuts mode, a list of every binding.

### Shell

- `bootstrapMeridian(options)` always installs the shell and the platform modules it depends on
  (`shellModules`), then the application's modules. An application module with the same id replaces a
  shell module. `provideMeridianShell()` exposes the same setup for tests.
- **Startup.** The main window renders the splash screen at once. `ShellStartup` applies branding,
  runs `MeridianPlatform.start()` with progress, shows the workbench, and calls `markShowing()` after
  it has rendered.
- **Error handling.** `MeridianErrorHandler` logs every uncaught error under `meridian.errors` and
  announces it in the status bar. The notifications module (Phase 5) will turn those records into
  "Unexpected exception" notifications.
- **Toolbars.** Toolbar visibility is a user-overlay attribute (`visible: false`) on the `Toolbars`
  entry, so it persists and "Reset Toolbars" restores it. The toolbar area's context menu and
  View › Toolbars toggle it. The full "Customize Toolbars" dialog needs `@meridian/dialogs` and comes
  with Phase 5.
- **Menu bar.** Top-level menus are submenu entries of the `Menu` folder. `Alt` plus a mnemonic
  (`&File`) opens a menu, and `F10` focuses the bar.

### Small core additions

- `StatusDisplayer` lives in core, so that any module can show status text and actions can report
  chords without depending on the shell.
- `ContributionOutlet` renders a component contributed by a registry entry, in its module's injector.
- `mergeLayers()` and `ModuleManager.injectorFor(entry)`.

### `@meridian/ui` (first subset)

- Design tokens are global CSS custom properties on `:root`, so CDK overlays (which live under
  `<body>`) are themed too. `<mp-theme-styles>` (`ViewEncapsulation.None`) adds them, with a dark theme
  that follows the operating system and `data-mp-theme` / `data-mp-density` hooks for Phase 7.
- Icons are data in the `Icons` registry folder, rendered as SVG path data with no `innerHTML`, so
  branding replaces an icon by contributing the same id. The built-in set is drawn for Meridian.
- `button[mpButton]` and `button[mpIconButton]` are attribute-selector components, so ESLint's
  component-selector rule now allows `mp`/`crm`-prefixed camelCase attribute selectors too.

## Consequences

- An action's `perform` must keep its own imports lazy. A Phase 10 test will check the loaded chunks.
- Modules that want keyboard-reachable custom menu content must express it as `menuItems()`.
- Window-related actions (Close Others, Reset Windows, view switching with `Ctrl+F6`) and the Quick
  Search provider for open views arrive with the window system in Phase 3.
