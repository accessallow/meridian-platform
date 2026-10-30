# ADR 027: Tab indents in the Source editor

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 012, ADR 025

## Context

In the Source element, Tab moved the focus to the next control, as in any text area. Users of a
code editor expect it to indent. Taking Tab away from focus navigation must not trap keyboard
users in the editor (WCAG 2.1.2, No Keyboard Trap).

## Decision

- **Tab inserts an indent** at the caret, replacing a selection on one line. When the selection
  spans lines, every selected non-empty line is indented. **Shift+Tab removes one indent** from
  the line, or from each selected line.
- **The indent follows the text:** a tab where lines are indented with tabs, otherwise the
  smallest leading run of spaces, and a tab for text that has none yet.
- **Escape, then Tab or Shift+Tab, moves the focus** as usual, as in CodeMirror and VS Code.
  The text area's description says so ("Press Escape, then Tab, to leave the editor").
  Escape still does whatever else it does there, such as closing a slid-in window.
- Changes go through the browser's `insertText` command, so the field's own Ctrl+Z history and
  `input` events behave as for typing. The platform's undo records them as typing. Where the
  command is missing, the text is set directly and an `input` event is sent.
- `IndentKeys` (`textarea[mpIndentKeys]`) holds the behaviour, so other text areas can use it.

## Consequences

- Indenting works without a mouse, and the editor can still be left from the keyboard.
- Ctrl+Tab and other shortcuts with Tab are left to the browser and the key bindings.
