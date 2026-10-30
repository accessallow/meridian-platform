# ADR 020: Virtual icon view and Output, notification history, dialog mnemonics

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 010, ADR 011

## Context

Four gaps were left from Phases 4 and 5:

- The icon view and the Output window rendered every item, so a large folder or a long build log
  made them slow.
- The notification centre forgot everything on reload.
- Dialog buttons had no mnemonics, while menus did.

## Decision

- **`VirtualViewport` moves to `@meridian/ui`**, so that views outside the explorer can use it.
  - With `columns`, `TreeController` treats the viewport's rows as lines of that many items.
  - The icon view gives tiles a fixed size and clamps labels to two lines, so lines of tiles
    have a fixed height and only the visible ones render.
- **The Output window renders only the visible lines.**
  - The line height follows the user's font size.
  - The current Find match's line is scrolled into view, so that it is rendered.
  - Following the end reacts to new output only, not to highlighting.
  - Word Wrap makes lines vary in height. There, every line stays in the DOM with
    `content-visibility: auto`, which skips the layout and painting of lines out of view.
    Measuring wrapped lines was not worth the complexity under the 10,000-line cap.
- **The notification centre keeps its history** through the `StorageService`
  (`meridian.notifications` / `history`).
  - It saves the title, detail, details, category, time and read state. Actions are code that
    belongs to the session that added them, so they are not kept.
  - Restored notifications show no balloon. Notifications of the new session come first.
  - It loads before it first saves, so an early notification cannot overwrite the history.
- **Dialog buttons have mnemonics**, as in menus: `&` in a label marks the letter, and `Alt`
  with it presses the button.
  - `MnemonicButton` (`mpMnemonic`) marks a button and sets `aria-keyshortcuts`.
    `DialogMnemonics` on the dialog presses the enabled button with that letter.
  - Plain letters are not used, because panels have fields and type-ahead lists.
  - A modal dialog stops every `Alt` and letter key, so the menu bar behind it never opens.
  - The standard labels gain letters: Yes, No, Back, Next, Finish, Save, Discard and Apply. OK
    and Cancel get none, because Enter and Escape press them.

## Consequences

- Folders and logs of any length within the caps stay fast. Wrapped output is bounded by the
  10,000-line cap rather than by virtualisation.
- Applications get dialog mnemonics by adding `&` to their option labels.
- Old error notifications, with their stack traces, stay in browser storage until the user
  clears the centre.
