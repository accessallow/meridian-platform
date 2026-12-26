# Lookup in depth

Lookup is how Meridian modules find each other's objects without depending on each other: the
NetBeans `Lookup`, rebuilt on signals. ADR 007 records the design.

## Keys

A lookup is queried by a **key**: a class (`lookup.lookup(Node)`) or a **capability token**:

```ts
export interface CustomerRepository { … }
export const CustomerRepository = capability<CustomerRepository>('crm.CustomerRepository');
```

Tokens are interned by name, so two bundles that create `capability('crm.Customer')` get the
same token. That matters for plugins, which are built separately.

## The lookups you meet

| Lookup                   | Holds                                                    | Read it with                                  |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------- |
| `DefaultLookup`          | Services registered by enabled modules                   | `lookupSignal(Key)`, `injectLookup(Key)`      |
| `GlobalContext.lookup`   | The active view's lookup: its selection and capabilities | `inject(GlobalContext).lookup.lookupAll(Key)` |
| A view's `ViewContext`   | Its own content, its activated nodes, its action map     | `view.setLookup(…)`, `view.activatedNodes`    |
| A `Node` or `DataObject` | The domain object and its capabilities                   | `node.lookup.lookup(Key)`                     |

## Services: registration, order and replacement

```ts
services: [
  {
    id: 'crm.data.memory.repository',
    token: CustomerRepository,
    useClass: MemoryCustomerRepository,
    position: 100,
  },
];
```

- Services are created lazily in the module's injector, so they can `inject()`. So are views and
  actions: the module that contributes the instance counts, even if another module overrides the
  entry's attributes or position (ADR 034).
- Several services for one key are ordered by `position`; `lookup()` returns the first.
- `supersedes: ['crm.data.memory.repository']` hides another service while the module is
  enabled. Enabling `crm.data.rest` this way swaps the data source of CRM Studio live.

## Reading is reactive

Everything a lookup returns can be read inside a `computed` or a template, and updates when
modules are enabled or disabled, or the selection changes:

```ts
readonly repository = lookupSignal(CustomerRepository);   // Signal<CustomerRepository | null>
readonly customers = computed(() => this.repository()?.customers() ?? []);
```

`lookup.result(Key)` gives the full result (`instances`, `first`) as signals; `injectLookup(Key)`
returns a snapshot and throws if nothing provides the key (use it in action `perform`s).

## Selection as context

The active view's lookup is the global context. Explorer views put their selected nodes (and
each node's lookup) there, editors put their DataObject there, so:

- the Properties view shows `GlobalContext.lookup.lookupAll(Node)`;
- the Navigator shows panels for whatever capability the context holds (`crm.Customer`);
- context-aware actions are enabled when the context has their key.

Neither side knows the other. `crm.navigator` shows the orders of the customer selected in
`crm.explorer`, or of the customer open in `crm.editor`, without depending on either.

## Putting objects in a lookup

```ts
const content = new InstanceContent();
const lookup = new AbstractLookup(content);
content.add(customer, Customer); // under a capability token
content.add(this); // under its class
content.remove(customer);
```

`ProxyLookup` merges lookups (a view's lookup is one), `Lookups.fixed(...)` makes an immutable
one, `Lookups.keyed([Customer, customer])` an immutable one with capability tokens (safe to create
inside a `computed`), and `Lookups.forPath('Some/Folder')` exposes a registry folder's instances.

## Rules of thumb

- Across modules, use Lookup; inside a module, use Angular DI.
- Depend on the API module that defines a token, never on the module that implements it.
- Read lookups through signals in views, so they follow supersedes and selection changes.
