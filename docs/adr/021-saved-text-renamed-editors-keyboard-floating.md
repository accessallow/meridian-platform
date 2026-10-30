# ADR 021: Undo to the saved text, editors that follow renames, keyboard floating windows

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 009, ADR 012

## Context

Three gaps were left from Phases 3 and 6:

- Undoing back to the saved text left a document marked modified.
- An editor in a saved layout was found by the path it was opened with, so after a file was
  renamed or moved, a reload showed "no longer exists".
- Floating windows could be moved and resized only with the mouse.

## Decision

- **A DataObject remembers the text it last loaded or saved.** `setText` with that text marks
  it unmodified and withdraws its `Savable`, whether the text came from Undo or from typing.
  - Comparing text is simpler than tracking undo positions and also covers typing the text back.
  - A save clears the modified state only if no edit arrived while the file was being written.
- **Document editors save the file's current path in their view state** and open that path on
  restore, ahead of the view's key. The view's key, and so its instance id, stays the path the
  editor was opened with, because the window system cannot re-key a view.
  - The editor looks for its file in `onViewOpened`, which runs after `restoreState`.
  - The DataObjects record which file each document editor shows. Opening a new file under a
    path whose editor shows another file uses a new key (`path#2`).
- **Floating windows get a Move or Resize button** in the title bar. While it has the focus,
  the arrow keys move the window and Shift with the arrow keys resizes it from the bottom right
  corner.
  - The step is 10 pixels, or 1 with Ctrl.
  - Moves and sizes stay within the docking area and above the minimum size.
  - A polite live region announces the new position or size.
  - A button rather than a focusable title bar keeps a real role and name for assistive
    technology. Arrow keys do nothing else on a button.

## Consequences

- Undo, Save and the close and exit prompts agree on what is unsaved.
- Layouts survive renames and moves. An editor tab that was never shown after a reload is
  assumed to show the file at its key until it is created.
- Every floating-window operation now has a keyboard path, which WCAG 2.1.1 requires.
