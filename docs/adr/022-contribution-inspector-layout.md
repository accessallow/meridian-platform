# ADR 022: A two-pane Contribution Inspector

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 007

## Context

The Contribution Inspector (Tools › Contribution Inspector in development builds) was written in
Phase 1, before the theme existed. It printed every registry folder, one after another, each with
its own table, and showed attributes as one line of raw JSON. It used none of the design tokens,
so it ignored dark mode and high contrast. It lives in `@meridian/core`, which cannot depend on
`@meridian/ui`.

## Decision

- **Two panes, like the NetBeans System FileSystem browser.**
  - The left pane is a `listbox` of folders with their entry counts. The parent path is muted,
    so the folder's own name stands out. The arrow keys, Home, End, PageUp and PageDown move the
    selection.
  - The right pane shows the selected folder's entries in a table with a sticky header. Ids and
    links are monospaced and do not wrap. Contributors are chips. Attributes are a key and value
    list, with messages shown as `msg('key')` and functions as `ƒ()`.
  - The right pane takes the focus, so the keyboard can scroll a long table.
- **One filter** matches folder paths and entry ids. A folder that matches only through its
  entries shows only those entries.
- **It styles itself with the theme's CSS custom properties only**, so it stays in
  `@meridian/core` with no dependency on the UI library, and follows light, dark and high
  contrast.

## Consequences

- The axe check covers the inspector in light and dark.
- `color-text-muted` is not checked against `color-selected` by `checkContrast`. The inspector
  uses full-strength text on its selected row; other views showing muted text on a selection
  should do the same.
