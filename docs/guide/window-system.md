# The window system

`@meridian/windows` is the NetBeans window system: views (TopComponents) docked in modes, with
drag and drop, sliding sides, floating windows, maximise, groups, roles and persistence. ADR 009
records the design.

## Registering a view

```ts
layer: registerViews({
  id: 'crm.customers',
  component: () => import('./customers-explorer').then((m) => m.CustomersExplorer),
  mode: 'explorer', // editor | explorer | navigator | properties | output | your own
  displayName: 'Customers',
  icon: 'users',
  openAtStartup: true,
  persistence: 'always', // always | onlyOpened (default) | never
  menuPosition: 100, // its Window-menu item; menuPath: null for none
});
```

Each registration adds an entry to `Windows/Views` and an "open" action in the Window menu. The
component loads on first show.

## Documents: one instance per key

```ts
registerViews({ id: 'meridian.document', mode: 'editor', singleton: false, … });
await windows.open('meridian.document', { key: '/notes/todo.txt', input: dataObject });
```

The key survives reloads; `input` does not. Restore from the key (the MultiView editor finds its
DataObject by path).

## Inside a view: `ViewContext`

```ts
const view = inject(ViewContext);
view.displayName.set('Acme');
view.dirty.set(true);
view.tooltip.set('/crm/acme');
view.setLookup(dataObject.lookup); // what the global context sees
view.activatedNodes.set([node]); // the selection, for Properties and actions
view.actionMap.set(CallbackKeys.save, { perform: () => save(), enabled: () => dirty() });
view.undoRedo.set(undoManager); // Edit › Undo and Redo use it
```

Optional lifecycle methods on the component: `canClose()` (ask to save), `serializeState()` and
`restoreState()` (scroll positions, toggles), `onViewShowing()`, `onViewActivated()`…

A reusable component inside a view keeps its own state with the layout through
`view.persistPart(key, { save, restore })`; call the handle's `changed()` when it changes. Explorer
trees save their expanded nodes this way (ADR 019).

## Layout and persistence

- The layout is an immutable split tree of modes. Users rearrange it by dragging tabs onto a
  mode's tab strip or an edge, with the splitter keys, or with the tab menu (Move To, Split,
  Float, Minimize).
- Minimised views wait on a side bar. Resting the mouse on a button slides the view in without
  activating it; a click or the focus keeps it (ADR 023). Floating windows move and resize with
  their Move or Resize button's arrow keys too (ADR 021).
- It is saved per role, debounced, through `StorageService`. **Window › Reset Windows** restores
  the default.
- **Roles** are named layouts registered in `Windows/Roles`
  (`{ id: 'reports', attrs: { displayName: 'Reports', views: [...] } }`), switched from
  **Window › Layouts**. A view can open in another mode there: `{ view: 'acme.map', mode: 'editor' }`
  (ADR 036).

## Rules

- A view component lives from first show until the view closes; its element moves between
  modes. Do not keep DOM references across moves.
- State other code reads at once (such as the global context) must be set directly, not in an
  `effect`.
- Keyboard: tabs follow the WAI-ARIA tabs pattern; `Ctrl+F6` cycles windows, `Shift+Escape`
  maximises, `Ctrl+Alt+W` closes (see [Keyboard](keyboard.md)).
