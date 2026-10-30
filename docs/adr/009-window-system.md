# ADR 009: The window system

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Phase 3 builds the specification's section 5: views (TopComponents), modes, the split layout, docking
by drag and drop, sliding sides, floating windows, maximise, groups, roles and persistence. The
specification rules out third-party docking libraries. Several mechanisms had to be chosen.

## Decision

### A pure layout model

`layout/layout.ts` holds the whole window state as plain, serialisable, immutable data
(`WindowLayout`), with pure functions for every operation: add, remove, move, split, minimise,
float, dock, maximise and resize.

- The docking area is a tree of splits (horizontal or vertical, with weights) whose leaves are modes.
- Sliding sides (`slide-left`, `slide-right`, `slide-bottom`, `slide-top`) and floating windows are
  modes outside the tree.
- Modes defined by modules (`Windows/Modes`) are permanent. Modes created by splitting or floating
  disappear when emptied.
- **The default layout** follows each mode's `area`. Left modes stack in a left column and right
  modes in a right column. The middle column holds top modes, the editor(s) side by side, then
  bottom modes. Modes from modules enabled later are added at their area's edge.
- **Minimising** sends a view to the side nearest its mode's centre. Floating and minimised views
  remember the mode to dock back into.
- **Rendering hides empty view modes** (the editor area always shows) and renormalises weights.
  Splits keep their ids even with one visible child, so a splitter's resize reaches the real tree
  (`setVisibleWeights`).
- `moveView`'s index is the view's final position, matching CDK drag-drop.

### Views and their components

- `registerView`/`registerViews` produce the `Windows/Views` entry, with plain-data attributes and a
  lazy component, plus an open action in the Window menu (or `menuPath`). The action reaches the
  window manager through the `VIEW_OPENER` token, which avoids an import cycle.
- **Components are created on first show**, inside the contributing module's injector, with a
  `ViewContext` element injector.
- **Components belong to the window manager, not to the mode showing them.** They are attached to
  the `ApplicationRef` for change detection, and the `ViewSlot` directive moves their host element
  between slots. Inserting into a slot's `ViewContainerRef` does not work: Angular destroys a
  container's views before the slot's `ngOnDestroy` can detach them. So a view moved out of a mode
  that disappears would be destroyed.
- Lifecycle hooks (`onViewOpened`, `Showing`, `Hidden`, `Activated`, `Deactivated`, `Closed`,
  `canClose`, `serializeState`, `restoreState`) are optional methods on the component.
- **`ViewContext`'s lookup** merges the view's own lookup (`lookupContent` or `setLookup`), its
  activated nodes, and its `ActionMap`. Undo and Redo are wired to `undoRedo` automatically.
- **Instance ids.** A singleton view's id is its view id. Other instances are `viewId:key`, and an
  explicit key always opens a separate instance (which is how clones work).

### The window manager

- `WindowManager` owns the layout signal. The global context, and the activation it reflects, are
  updated synchronously with every layout change rather than in an effect, so code that activates a
  view sees the new context at once.
- Focus is a pending request that the mode, or slide-in panel, showing the view claims once
  (`takeFocus`). A stale request can never steal focus later.
- **Closing asks `canClose`.** `closable: false` views cannot be closed by the user. Disabling a module
  asks its open views first, through a module disable guard, and vetoes the change if one refuses.
  Views whose module disappears without that are dropped silently.
- **Persistence.** Each role's layout is stored at `meridian.windows/layout:<role>` (debounced
  300 ms), and the current role at `meridian.windows/role`. Views with `persistence: 'never'` are left
  out. Open views store `serializeState()`, and `persistence: 'always'` views keep their state when
  closed.
- `openAtStartup` applies once per view id (`known`), whether the layout is new or the view's module
  is enabled later.
- **Groups** (`Windows/Groups/<id>`) open their views and later close only those they opened.
- **Roles** (`Windows/Roles`, with an optional `views` list) each have their own saved layout.
  Switching serialises and replaces every view.
- **Reset Windows** rebuilds the role's default layout. Documents (views registered for an editor
  mode) stay open.

### The docking area

- `Workspace` renders the visible tree, or the maximised mode alone. Around it go the side bars of
  minimised views (a slide-in panel opens on click and closes on Escape or when focus leaves), the
  floating windows, and the drop indicator.
- **Tabs follow the WAI-ARIA tabs pattern.**
  - Arrows, Home and End move between tabs. Enter and Space focus the view.
  - Alt+Shift+Left/Right reorder.
  - Double-click maximises, and middle-click closes.
  - A context menu offers Close, Close Others, Close All, Close Document Windows, Maximize,
    Minimize, Float or Dock, Move To, Split and Clone.
  - Editor modes add a documents dropdown and modified markers.
- **Drag and drop** uses the CDK. Tab strips are connected drop lists, so dropping on a strip
  reorders or moves. Dropping elsewhere uses `DockingService`'s target: a mode's centre moves the
  view there, and its outer quarter on any side splits the mode on that edge. The indicator shows
  the target.
- **Splitters** are WAI-ARIA window splitters: pointer drag, plus arrow keys and Home/End.
  `aria-valuenow` is the position between the two panes.
- **Floating windows** are in-page panels moved by their title bar (CDK free drag) and resized
  natively (CSS `resize`). Their bounds persist. From the keyboard, their Move or Resize button
  takes the arrow keys (ADR 021).
- **Keyboard.**
  - `Ctrl+F6` and `Ctrl+Shift+F6` cycle windows, because browsers reserve `Ctrl+Tab`.
  - `Shift+Escape` maximises.
  - `Ctrl+Alt+W` closes, and `Ctrl+Alt+Shift+W` closes all documents.

### Developer tools

With `debug: true`, `provideMeridianShell` installs `windowsDebugModule`, which registers the
Contribution Inspector as a view (Tools › Contribution Inspector).

## Consequences

- The model can be tested exhaustively without a DOM. Playwright covers real drag geometry,
  splitter keys, sliding, floating and persistence across reloads.
- A view component is created once per instance and destroyed only when the view closes or its
  role is switched away, so it should not assume it stays in one DOM location.
- Not yet done:
  - Keyboard-only floating window resizing. The context menu offers Dock instead.
  - Hover-to-slide (click is used).
  - A real pop-out window (Window Management API), left as a later enhancement.
