# ADR 028: Restored tabs show their file, renamed nodes stay expanded, themed check boxes

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 009, ADR 013, ADR 018, ADR 019, ADR 021

## Context

Four gaps were left from earlier follow-ups:

- A tree saved its expanded nodes only when the expansion changed. Renaming an expanded node
  did not save, so after a reload the saved path named the old node and it came back
  collapsed.
- After a reload, an editor tab that had not been shown yet had no component. It showed the
  view's generic name ("Document"), and nothing knew which file it showed: opening the file
  opened a second editor, and a new file under the tab's original path took the tab over.
- Check boxes and radio buttons kept the browser's rendering, which ignores the theme.
- `checkContrast` did not check secondary text on the selection colour, where tree rows and
  hovered menu items show descriptions and shortcuts. The dark theme failed it (4.05:1).

## Decision

- **Trees save when an expanded node, or one above it, is renamed**, as well as when the
  expansion changes. Nodes are still saved by name path (ADR 019).
- **The layout keeps what each tab showed.** When the layout is saved, each view's title,
  tooltip and icon are stored with it (`OpenView.presentation`) where they differ from the
  view's definition. A restored view shows them until its component is created and sets its
  own. This applies to every view, not only documents.
- **`WindowManager.savedState(instanceId)`** returns a view's component state: what
  `serializeState()` returns for a created view, and the state it will be restored with for one
  not created yet. Other modules can find out what an unshown view shows without creating it.
- **Document editors restored with the layout are bound to their files at once.** The
  resources module watches the open views. For each document editor, it reads the saved path
  (or the key) and attaches that file's DataObject to the editor.
  - The DataObject keeps the tab's title, tooltip, icon and modified marker in step with the
    file. It does this for every editor, which the MultiView editor used to do itself.
  - Opening the file waits for the binding, then activates the bound editor.
  - A new file under a bound editor's key gets its own editor (`path#2`).
  - When a bound file moves or is renamed before its editor is shown, the editor's component
    is created, so that the layout saves the new path. Its element is not shown until the tab
    is selected.
- **Check boxes and radio buttons are drawn from tokens** by global rules in `ThemeStyles`,
  for every `.mp-root` and overlay. The box uses the control border (3:1), checked controls the
  accent with the accent text for the mark (4.5:1), and disabled controls the disabled colour.
  With forced colours (Windows contrast themes), the system's controls come back, because those
  themes replace the backgrounds that draw the marks.
- **Secondary text must meet 4.5:1 on the selection colour.** The pair is in
  `CONTRAST_REQUIREMENTS`. The dark theme's secondary text is now `#b4b4b9` (4.65:1 on the
  platform's selection, 4.75:1 on CRM Studio's).

## Consequences

- Restoring a layout shows the right names on every tab without creating any components.
- Restoring a layout with document editors resolves their files at startup. With the
  storage-backed provider, that loads the file tree, which the Files view loads anyway.
- A file moved while its editor is in the background loads its editor then, not when the tab
  is first selected.
- The tab titles stored in a layout are in the language they were shown in. A view that sets
  its own title replaces them when it is created.
- A component that styles its own check boxes must use a more specific selector than the
  global rules, or leave the global look alone.
