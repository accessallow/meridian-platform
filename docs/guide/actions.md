# Actions

Actions are commands with a name, icon, shortcut and enablement, placed in menus, toolbars,
context menus and Quick Search through the registry (ADR 008). See also [Keyboard](keyboard.md).

## Context-aware actions

```ts
export const exportCustomersAction = defineAction<Customer>({
  id: 'crm.customer.export',
  category: 'Customers',
  displayName: '&Export to CSV', // & marks the mnemonic
  icon: 'arrow-down',
  context: { key: Customer, cardinality: 'many' }, // enabled while ≥ 1 Customer is selected
  references: [
    { path: 'Menu/Customers', position: 400 },
    { path: 'Toolbars/CRM', position: 200 },
    { path: 'Crm/Customer/Actions', position: 200 }, // the customer nodes' context menu
  ],
  perform: (customers) => {
    const injector = inject(Injector); // perform runs in the module's injector
    return import('./tasks').then((m) => m.exportCustomers(injector, customers));
  },
});
// layer: registerActions(exportCustomersAction)
```

- `cardinality` is `one`, `many` or `any`; `enabledWhen(context)` and `checked(context)` refine
  it and must read signals.
- Keep `perform` small and import the real work lazily.
- `menuItems(context)` builds dynamic submenus (View › Toolbars is one).

## Callback actions: one command, many handlers

Copy, Cut, Paste, Delete, Rename, Find, Undo, Redo, Save, Save All, Close, Select All and Refresh
are **callback actions**: their key binding and menu item are global, and the active view
decides what they do:

```ts
inject(ViewContext).actionMap.set(CallbackKeys.save, {
  perform: () => document.save(),
  enabled: () => document.modified(),
});
```

Application-wide handlers go in `GlobalActionMap` (Save All does).

## Menus, toolbars and shortcuts

- Top-level menus are `submenu()` entries in `Menu`; items go in `Menu/<Name>`.
- Toolbars are `submenu()` entries in `Toolbars`; buttons go in `Toolbars/<Name>`. Users show,
  hide and reorder them (View › Customize Toolbars).
- `keybinding: 'Ctrl+Alt+C'` adds a `Shortcuts` entry. Chords work (`'Ctrl+K Ctrl+S'`).
  Profiles override bindings in `Keymaps/<profile>`, and users rebind them in Tools › Options ›
  Keymap.
- Never bind shortcuts the browser reserves (`Ctrl+N`, `Ctrl+T`, `Ctrl+W`…); the keyboard
  guide lists the substitutes.

## Quick Search

Every action is found by Quick Search (`Ctrl+I`) and the command palette (`Ctrl+Shift+P`). Add
your own providers:

```ts
QuickSearch: [
  quickSearchProvider('crm.customers', { category: 'Customers', provider: () => CustomerSearch }),
];
```

## Testing

```ts
const actions = test.inject(ActionService);
expect(actions.state(exportCustomersAction).enabled()).toBe(false);
await actions.perform('crm.customer.export');
```
