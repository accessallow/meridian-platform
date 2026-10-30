# ADR 019: View parts keep state with the layout; trees keep their expansion

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 009, ADR 010

## Context

Explorer trees forgot which nodes were expanded on every reload. NetBeans explorers save their
expanded paths in the TopComponent's state. Here a view's state is whatever its component's
`serializeState()` returns (ADR 009), so every view with a tree would have to reach into it and
save the paths itself. The tree is a reusable component inside the view, and it is the one that
knows what is expanded.

## Decision

- **`ViewContext.persistPart(key, { save, restore })`** lets any component inside a view keep
  state with the window layout, next to the component's own.
  - `restore` runs at once with the state last saved under the key, if any.
  - The returned handle's `changed()` asks the window manager to save soon (the usual
    debounce), and `dispose()` keeps the part's last state for when it registers again.
  - With parts, the stored view state becomes `{ 'meridian.viewParts': 1, view, parts }`. The
    component still gets only its own state in `restoreState()`. Views without parts store
    exactly what they did, so existing layouts keep working.
- **Tree and outline views save their expanded nodes** under `explorer.<stateKey>` (`tree` and
  `outline` by default). Give each tree in a view its own `stateKey`; an empty one opts out.
  - A node is saved as the path of names below the root, because nodes are rebuilt on reload.
  - Restored paths expand as their nodes load. A path whose node is gone is dropped.
  - Expansion inside a collapsed node is kept, as within a session.
- Trees outside a window-system view (in a dialog, for example) do not save anything.

## Consequences

- Every explorer tree remembers its expansion with no code in the view.
- Other view parts (scroll positions, split sizes, sort orders) can use the same mechanism.
- Names identify nodes, so renaming a node, or siblings with the same name, can restore the
  wrong node or none. That only affects what is expanded.
