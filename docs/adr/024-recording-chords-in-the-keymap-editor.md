# ADR 024: Recording two-step shortcuts in the Keymap editor

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 013

## Context

The key binding service has supported chords such as `Ctrl+K Ctrl+S` since Phase 2, but
Options › Keymap recorded one keystroke per shortcut. Users could not set a chord without
editing code or `Keymaps/<profile>` entries.

## Decision

- **A second key within two seconds of the first makes a two-step shortcut.** The field shows
  the first key at once, with a dashed accent border, and a polite live region says "Ctrl+K:
  press a second key for a two-step shortcut, or Enter to keep it".
  - Enter, Tab, Escape, leaving the field, or the two seconds passing keep the first key alone.
    Tab and Escape keep their usual meaning too.
  - Lone modifiers and browser-reserved keys are ignored at either step.
  - Shortcuts are at most two steps, as in NetBeans and the built-in bindings.
- **Overlaps are conflicts.** Besides the same shortcut on two actions, a shortcut that is the
  first step of another one is flagged ("Overlaps with Copy (Ctrl+K Ctrl+S)"), because the first
  step would run its own action and the chord could never be completed.

## Consequences

- Every binding the platform can run can now be set in the Keymap editor.
- A user who presses two shortcuts in quick succession to try them gets a chord, and has to
  press Backspace or record again. The dashed border and the live region make this visible.
