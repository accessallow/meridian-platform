# ADR 017: Every node has a context menu with its standard actions

- **Status:** Accepted
- **Date:** 2026-10-30
- **Amends:** ADR 010

## Context

Under ADR 010 a node's context menu showed exactly the actions the node listed in `actions`. A
node that listed none, such as an order, a product or a folder in CRM Studio, had no context menu,
although it could be cut, copied, refreshed or shown in Properties. Nodes that did list actions
did it differently: a customer showed Open twice and two Delete items, while sample accounts
spelled out Cut, Copy, Delete and Rename by hand. Users found right-click inconsistent.

NetBeans leaves the whole list to each node, and in practice every node repeats the same
`SystemAction`s. We want the platform to do that once.

## Decision

- **`NodeActions.menuItems` appends the standard actions that apply** after the node's own
  actions, in groups split by separators:
  1. Cut, Copy and Paste. Cut and Copy show when every selected node allows them
     (`canCut`/`canCopy`). Paste shows for one node while the clipboard holds nodes it accepts.
  2. Delete (`canDestroy` on every node) and Rename (one node, `canRename`).
  3. Refresh (one node with children).
  4. Properties (opens the Properties window) when a node has property sets.
- **An action shows once**, where it first appears. Nodes that list a standard action
  themselves keep their position for it, so existing lists keep working.
- **`Node.refresh()`** is what Refresh runs. By default it computes the children again. A node
  over a data source passes a `refresh` option to reload the source, as the CRM folders reload
  the repository. `FilterNode` delegates it to the original.
- **Domain actions go in a folder per object type**, so other modules can add to them:
  `Crm/Customer/Actions` (Open, Export to CSV), `Crm/Order/Actions` (Open Customer) and
  `Crm/Customers/Actions` (New Customer… on the Customers folder). The CRM-specific Delete
  Customer stays in the Customers menu and is no longer in the context menu, where the standard
  Delete does the same through the node.

## Consequences

- Every node whose object supports something has a menu, and the same operation is always in
  the same place and order.
- A node that supports nothing (no actions, no capabilities, no children, no properties) still
  has no menu, because an empty menu helps no one.
- Nodes cannot opt out of the standard actions. They control them through their capabilities
  (`canCopy` and so on), which also decide whether the action is enabled.
