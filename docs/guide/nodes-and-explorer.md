# Nodes and explorer views

Nodes present objects in trees, lists and tables; explorer views show them; the property sheet
edits them. This is the NetBeans Nodes and Explorer API (ADR 010).

## Nodes

```ts
const folder = new Node({
  displayName: 'Customers',
  icon: 'users',
  children: Children.create(new CustomerKeys(repository), { async: true }),
  actions: [`meridian.${CallbackKeys.paste}`],
});
```

- Presentation (`name`, `displayName`, `htmlDisplayName`, `icon`, `shortDescription`) is
  signals: set them and every view updates.
- `lookup` carries the domain object and its capabilities; the selection puts it in the global
  context.
- Override `canRename`/`setName`, `canDestroy`/`destroy`, `canCopy`, `canCut`,
  `canDrop`/`drop` and `refresh` for behaviour. `new Node({ refresh })` reloads a data source
  on Refresh instead of only computing the children again.
- `actions` are the node's own actions: action ids, `null` separators or
  `{ folder: 'Some/Actions' }`, so other modules can add to a node's context menu. Put domain
  actions in a folder per object type.
- **The context menu ends with the standard actions that apply** (ADR 017): Cut, Copy and
  Paste; Delete and Rename; Refresh; Properties. They follow the node's capabilities, so do
  not list them yourself. Each action shows once.

### Children

- `Children.LEAF`, `Children.array(a, b)` (mutable), or `Children.create(factory, { async })`.
- A `ChildFactory<K>` returns keys from `createKeys(signal)` (an array, a promise, or a stream,
  for example from an `effect`) and builds a node per key. Nodes are reused by `keyId`, so
  selection and expansion survive refreshes.
- Children load when a view expands the node (`children.load()`), never in a `computed`.

### Beans

`BeanNode<T>` shows a plain object through a typed schema: categories, display names, enum
options, `validate`, read-only fields. Edits replace the bean immutably and call `onChange`:

```ts
new BeanNode(customerSignal, { nameKey: 'name', token: Customer, properties: [
  { key: 'name', displayName: 'Name' },
  { key: 'creditLimit', displayName: 'Credit limit', validate: (v) => { if (v < 0) throw … } },
]}, { onChange: (c) => repository.saveCustomer(c as Customer).then(() => undefined) });
```

## Explorer views

Provide an `ExplorerManager` in the component; every explorer view inside shares its selection:

```ts
@Component({
  providers: [ExplorerManager],
  imports: [TreeView, PropertySheet],
  template: `<mp-tree-view label="Customers" /> <mp-property-sheet />`,
})
export class CustomersExplorer {
  constructor() {
    inject(ExplorerManager).setRootContext(root);
  }
}
```

- `mp-tree-view`, `mp-outline-view` (a tree-grid with property columns, sortable),
  `mp-list-view`, `mp-icon-view` and `mp-choice-view` share the selection, keyboard model,
  type-ahead, in-place rename (`F2`), context menus (`Shift+F10`), drag and drop and virtual
  scrolling (10,000 nodes stay fast).
- Inside a window-system view, Delete, Rename, Copy, Cut, Paste, Refresh and Select All work
  with no code: the manager handles those callback actions. Delete asks first (Options ›
  General can turn that off).
- Inside a window-system view, tree and outline views remember their expanded nodes across
  reloads (ADR 019). Give each tree in a view its own `stateKey`, or `stateKey=""` to opt out.

## Properties and the Navigator

- The standard **Properties** view edits the selected nodes, several at once.
- Register editors for your own property types with `propertyEditors({ type: loader })`.
- `navigatorPanels({ contextType: 'crm.Customer', … })` adds a Navigator panel for whatever
  object of that capability the global context holds.

## Testing

```ts
createTestPlatform({
  modules: [
    coreModule,
    uiModule,
    actionsModule,
    nodesModule,
    windowsModule,
    dialogsModule,
    explorerModule,
  ],
  providers: [provideMeridianActions({ isMac: false }), provideMeridianWindows()],
});
```

jsdom has no layout or `DragEvent`; drag and drop and scrolling go in Playwright tests.
