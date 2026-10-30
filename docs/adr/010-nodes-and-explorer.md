# ADR 010: Nodes, explorer views and the property sheet

- **Status:** Accepted
- **Date:** 2026-10-29

## Context

Phase 4 builds the specification's section 6: the Node API, explorer views that share a
selection, the property sheet with an extensible editor registry, and the standard Properties and
Navigator views. NetBeans builds these on listeners, `PropertyChangeSupport`, Swing models and
`ExplorerManager.Provider` lookups up the component tree. Several mechanisms had to be chosen.

## Decision

### Nodes (`@meridian/nodes`)

- **`Node` is a concrete class with defaults** for every method, configured by `NodeOptions`.
  Simple nodes are created directly (`new Node({ displayName, icon, children, actions })`).
  Behaviour that needs state is added by overriding (`canRename`, `setName`, `destroy`, `canDrop`,
  `drop`…). This is the `AbstractNode` role. The specification's `abstract class` would force a
  subclass for every leaf.
- **Presentation is signals.** `name`, `displayName`, `htmlDisplayName`, `icon` and
  `shortDescription` are writable signals, so views update without listeners. `FilterNode` shares
  its original's signal objects, and `BeanNode` derives them from its bean with `linkedSignal`.
- **Nodes are lookup providers.** `Node.lookup` holds the domain object and capabilities. Core
  gained `LookupProvider`/`isLookupProvider`. The window system's view lookup now merges the
  lookups of activated objects that are providers, without depending on `@meridian/nodes`.
- **Children are lazy and explicit.**
  - `Children.nodes()` is empty until `load()` is called, usually by a view when a node is
    expanded. Reading `nodes()` inside a `computed` never starts loading, because writing signals
    there is forbidden.
  - `Children.LEAF`, `Children.array(...)` (mutable) and `Children.create(factory, { async })`
    are provided.
- **`ChildFactory<K>`.**
  - `createKeys(signal)` may return an array, a promise or a `Subscribable` (an RxJS `Observable`
    fits; streamed key lists update the children progressively).
  - A refresh aborts the previous request and ignores its late result.
  - Nodes are reused for keys that are still present (matched by `keyId`), so selection and
    expansion survive refreshes.
  - `async: true` asks views to show a "Please wait…" placeholder while keys load. A failure is
    exposed as `error()`.
- **Parent links** come from the `Children` list a node is in (a `WeakMap`), not from a mutable
  field. They are not reactive. Destroying a node marks it destroyed, and every `Children` filters
  destroyed nodes.
- **Properties.**
  - `property({ id, value, set, … })` builds a `Property` whose value is a signal. Without a
    setter it is read-only.
  - `type` selects the editor (`string`, `number`, `boolean`, `enum`, `date`, `color`, or a
    module's own type). `attrs` carries editor hints such as `min` and `max`.
  - `PropertySet`s are the categories.
- **`BeanNode<T>`** shows a plain object through a typed schema (keys, display names, categories,
  options, `validate`). The bean lives in a signal and every edit replaces it immutably. The
  node's lookup holds the current bean, and a capability token can register it under an interface
  type.
- **Actions are references** (`ActionRef`): an action id, an `ActionDefinition`, a
  `{ folder }` of actions, or `null` for a separator. They run against the global context like any
  other action. This works because the selected nodes and their lookups are the context while
  their explorer view is active.
- **The node clipboard** (`NodeClipboard`) holds copied or cut nodes for Paste. Their
  `clipboardData()` text also goes to the system clipboard where the browser allows it.

### The explorer (`@meridian/explorer`)

- **`ExplorerManager`** is provided in a component's `providers`, and descendant explorer views
  inject it. Angular's element injectors replace `ExplorerManager.Provider`.
  - It holds `rootContext`, `exploredContext` and `selectedNodes` signals.
  - Selection changes can be vetoed (`addSelectionVeto`).
  - Duplicates and destroyed nodes are dropped.
- **Integration with the window system.** When the manager is created inside a view, it writes
  its selection to `ViewContext.activatedNodes` synchronously, with no effect, so actions see the
  new context at once. It also installs handlers for the Delete, Rename, Copy, Cut, Paste, Refresh
  and Select All callback actions in the view's `ActionMap`. The global shortcuts, menus and
  toolbars therefore work in explorer views with no code in the view. `explorerLookup(manager)`
  gives the same selection lookup for other uses.
- **Rename and Select All** act in the explorer view that last had the focus
  (`attachView`/`activeView`). Renaming happens in place.
- **One row controller, several views.** `TreeController`, an internal composition object rather
  than a base class, implements rows from the root or explored context, expansion, selection,
  keyboard navigation and type-ahead (`RowNavigation`), in-place rename, drag and drop, context
  menus and preferred actions. The tree, outline, list and icon views each use it with a
  different template.
- **Virtual scrolling is our own.** A `VirtualViewport` directive renders only the visible
  fixed-height rows, plus an overscan, inside a full-height spacer. CDK virtual scroll was not
  used because:
  - its viewport measures layout, which does not exist in jsdom unit tests;
  - the `aria-activedescendant` pattern needs to scroll a row into view by index;
  - a sticky outline header needs an offset.
- **Accessibility.**
  - Views follow the WAI-ARIA patterns: `tree` and `treeitem` with levels and positions (rows
    outside the viewport are counted through `aria-setsize`/`aria-posinset`), `treegrid` with
    `aria-sort` column headers, and `listbox` for the list and icon views.
  - The container owns the focus and points at the focused row with `aria-activedescendant`, so
    one Tab stop covers the view.
  - Rows have no click-only behaviour: every pointer action has a key equivalent (arrows,
    Enter, Space, Shift+F10, F2). Cut and Paste are the keyboard alternative to dragging
    (WCAG 2.5.7).
- **Drag and drop is native HTML5**, because rows move between views and virtualisation makes CDK
  drop lists unsuitable. `NodeDrag` holds the dragged nodes, since native transfers carry only
  strings.
  - The middle of a row drops into it, and its edges drop before or after it (in the parent, at an
    index).
  - Ctrl copies.
  - A node is never dropped into itself or its descendants.
  - The target decides with `canDrop`.
- **The outline view** sorts the siblings at every level by a column: the display name or a
  property value. Numbers, dates and booleans compare naturally, text compares with numeric
  collation, and empty values go last.

### The property sheet

- **Shared properties.** `mp-property-sheet` shows the properties of its `nodes` input, or of the
  enclosing manager's selection. With several nodes it shows the properties they share (same id
  and type).
  - A mixed value shows as empty with a "(different values)" placeholder, or as an indeterminate
    checkbox.
  - A change applies to every node.
  - The layout is categories (property sets, collapsible) or alphabetical, with a description
    area that shows the focused property's description and errors (`role="alert"`).
- **The editor registry is the `PropertyEditors` folder.** Entries are keyed by type, and each
  entry's lazy instance is the editor component. `propertyEditors({ type: loader })` registers
  them. A module that depends on the explorer replaces a built-in editor by registering the same
  type, because the later contributor's instance wins. Types without an editor use the `string`
  editor.
- **The editor contract** is one input, `context: PropertyEditorContext`. It carries the value
  (`undefined` when mixed), `mixed`, `readOnly`, the label and the ids for `<label for>` and
  `aria-describedby`, `commit(value)` (which reports failures) and `invalid(message)`.
- **The custom editor dialog.** A property with `customEditor` gets a "…" button that opens a CDK
  dialog hosting that component with the same context.

### Standard views

- **The Properties view** (`meridian.properties`, `properties` mode) shows the nodes in the
  global context.
- **The Navigator view** (`meridian.navigator`, `navigator` mode) shows the first panel,
  registered under `Navigator/Panels` with `navigatorPanels(...)`, whose `contextType` (a
  capability name) has objects in the global context. A drop-down chooses when several apply.
  Panels get the objects as their `context` input.
- **Both keep their content while they are themselves active**, using `linkedSignal`. That is
  NetBeans' behaviour, and it lets the user edit what they selected elsewhere.
- **Opt-in.** The shell does not install `nodesModule` or `explorerModule`. Applications add them,
  as CRM Studio does.

## Consequences

- Explorer views work inside and outside the window system. Outside it, there are no callback
  action handlers and node actions see the global context without the selection.
- Large trees stay fast because only visible rows render. Flattening the visible tree is linear
  in the number of expanded rows, which is fine for 10,000 nodes (covered by unit and Playwright
  tests).
- Rows are fixed-height. Variable-height rows would need a measuring strategy.
- Not yet done:
  - Delete does not ask for confirmation, because `DialogDisplayer` arrives in Phase 5 (done:
    ADR 011).
  - Expansion state is not persisted across reloads (done: ADR 019).
  - The outline view's cells are read-only (edit in the property sheet).
  - `htmlDisplayName` relies on Angular's sanitiser rather than a NetBeans-style tag whitelist.
