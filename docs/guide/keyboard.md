# Keyboard

Meridian is keyboard-first. This page lists the default shortcuts, explains how bindings work, and
documents the substitutes Meridian uses for shortcuts that browsers keep for themselves.

## Default shortcuts ("Meridian Default" profile)

| Action                                | Shortcut                            | Notes                                            |
| ------------------------------------- | ----------------------------------- | ------------------------------------------------ |
| Undo / Redo                           | `Ctrl+Z` / `Ctrl+Y`, `Ctrl+Shift+Z` | Act on the active view                           |
| Cut / Copy / Paste                    | `Ctrl+X` / `Ctrl+C` / `Ctrl+V`      | Act on the active view                           |
| Delete                                | `Delete`                            |                                                  |
| Rename                                | `F2`                                | `Alt+Shift+R` in the Eclipse-like profile        |
| Select All                            | `Ctrl+A`                            |                                                  |
| Find                                  | `Ctrl+F`                            |                                                  |
| New… (from a template)                | `Ctrl+Alt+N`                        | Substitute for `Ctrl+N` (reserved)               |
| Save / Save All                       | `Ctrl+S` / `Ctrl+Shift+S`           |                                                  |
| Close                                 | `Ctrl+Alt+W`                        | Substitute for `Ctrl+W` (reserved)               |
| Refresh                               | `F5`                                |                                                  |
| Quick Search                          | `Ctrl+I`                            | `Ctrl+3` in the Eclipse-like profile             |
| Options                               | `Ctrl+Alt+S`                        | Tools › Options                                  |
| Command Palette                       | `Ctrl+Shift+P`                      | `Ctrl+Shift+L` in the Eclipse-like profile       |
| Keyboard Shortcuts                    | `Ctrl+K Ctrl+S`                     | A chord: press `Ctrl+K`, then `Ctrl+S`           |
| Exit                                  | `Ctrl+Q`                            |                                                  |
| Next / previous window                | `Ctrl+F6` / `Ctrl+Shift+F6`         | Substitute for `Ctrl+Tab` (reserved)             |
| Maximize or restore the active window | `Shift+Escape`                      | Or double-click its tab                          |
| Close all documents                   | `Ctrl+Alt+Shift+W`                  |                                                  |
| Open a menu                           | `Alt` + its underlined letter       | For example `Alt+E` for Edit                     |
| Focus the menu bar                    | `F10`                               | Arrow keys move, `Enter` opens, `Escape` closes  |
| Context menu                          | `Shift+F10` or the Menu key         | On any element with a context menu               |
| Press a dialog button                 | `Alt` + its underlined letter       | For example `Alt+N` for No; Enter and Escape too |

Open **Help › Keyboard Shortcuts** (`Ctrl+K Ctrl+S`) for the complete, current list, including
shortcuts added by modules.

## Shortcuts browsers reserve, and their substitutes

A web page cannot override some shortcuts: the browser handles them before the page sees them.
Meridian ignores bindings to them, logs a warning, and uses these substitutes.

| Reserved                                                                | Browser meaning                | Meridian substitute                                 |
| ----------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------- |
| `Ctrl+N`, `Ctrl+Shift+N`                                                | New window, new private window | `Ctrl+Alt+N` (by convention, for "New…")            |
| `Ctrl+T`, `Ctrl+Shift+T`                                                | New tab, reopen closed tab     | None by default                                     |
| `Ctrl+W`, `Ctrl+F4`                                                     | Close tab                      | `Ctrl+Alt+W` (Close)                                |
| `Ctrl+Shift+W`                                                          | Close window                   | `Ctrl+Alt+Shift+W` (by convention, for "Close All") |
| `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+PageUp`, `Ctrl+PageDown`            | Switch tabs                    | `Ctrl+F6` / `Ctrl+Shift+F6` to switch windows       |
| `Alt+F4`                                                                | Close window                   | None                                                |
| macOS: `Cmd+N`, `Cmd+T`, `Cmd+W`, `Cmd+Q`, `Cmd+Shift+N`, `Cmd+Shift+T` | Same as above                  | Same substitutes, with `Ctrl`                       |

`RESERVED_KEY_STROKES` in `@meridian/actions` holds the list. Shortcuts the browser uses but lets
pages override, such as `Ctrl+S` (save page), `Ctrl+F` (find) and `Ctrl+P` (print), work normally:
Meridian prevents the browser default when it handles them.

## How bindings work

- **Where they come from.** An action's `keybinding` becomes an entry of the `Shortcuts` registry
  folder: `{ id, attrs: { keys: 'Ctrl+S', action: 'meridian.save' } }`. A module can also add entries
  to `Shortcuts` directly.
- **Syntax.** Modifiers are `Ctrl`, `Alt`, `Shift` and `Meta` (`Cmd` and `Win` also work). `Mod`
  means `Meta` on macOS and `Ctrl` elsewhere. Keys use `KeyboardEvent.key` names: `Delete`, `F2`,
  `ArrowUp`, `Space`. Separate the strokes of a chord with spaces: `Ctrl+K Ctrl+S`. Letters and
  digits match the physical key, so `Alt+S` works even where Alt changes the character.
- **Profiles.** Entries of the `Keymaps` folder define profiles. The platform ships "Meridian Default"
  and "Eclipse-like". An entry in `Keymaps/<profile>` with the same id as a `Shortcuts` entry overrides
  its attributes, and `keys: ''` removes the binding. The chosen profile is a preference that
  persists. Tools › Options › Keymap changes the profile and records new shortcuts: focus a
  shortcut field and press the keys (Backspace removes it). Edits are user-overlay entries in
  `Keymaps/<profile>`, and Restore Defaults removes them.
- **Scope.** A focused view handles keys first: calling `event.preventDefault()` stops global
  handling. Bindings with a `scope` attribute are active only while the focus is inside an element
  marked `mpKeyScope="<scope>"`, and the innermost scope wins over outer scopes and global bindings.
- **Conflicts.** When several bindings of the same scope have the same keys, the one registered last
  wins, unless only another one's action is enabled. So a global `Delete` reaches the active view's
  handler when the view has one, and another Delete action otherwise.
- **Text fields.** Inside inputs and editable content, keys without `Ctrl`, `Alt` or `Meta`, and
  text-editing shortcuts (`Ctrl+C`, `Ctrl+Z`, `Ctrl+A`, `Ctrl+ArrowLeft`…), are left to the field.
  Function keys and `Escape` still reach the bindings.
- **Chords.** After the first stroke of a chord, the status bar shows "Ctrl+K was pressed. Waiting
  for the next key…". `Escape`, a non-matching stroke or three seconds without a key cancels it.
- **Changing shortcuts.** In **Tools › Options › Keymap**, focus an action's shortcut and press
  the keys. A second key within two seconds makes a two-step shortcut; Enter keeps the first key
  alone, and Backspace removes the shortcut. Shortcuts that clash or overlap are flagged.

## In the window system

| Where                                     | Keys                                           | Does                                                           |
| ----------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| A tab                                     | `ArrowLeft` / `ArrowRight`, `Home` / `End`     | Select the previous, next, first or last tab                   |
| A tab                                     | `Enter` or `Space`                             | Move the focus into the view                                   |
| A tab                                     | `Alt+Shift+ArrowLeft` / `Alt+Shift+ArrowRight` | Move the tab                                                   |
| A tab                                     | `Shift+F10` or the Menu key                    | Tab menu: close, maximize, minimize, float, move, split, clone |
| A splitter                                | Arrow keys, `Home` / `End`                     | Resize the panes on either side                                |
| A Source editor                           | `Tab` / `Shift+Tab`; `Escape`, then `Tab`      | Indent or outdent the line or selection; leave the editor      |
| A floating window's Move or Resize button | Arrow keys; `Shift` + arrow keys               | Move it; resize it (10 pixels, or 1 with `Ctrl`)               |
| A slid-in window                          | `Escape`                                       | Slide it out                                                   |

## Dialogs, wizards and status bar popups

| Where                    | Keys                                     | Does                                                         |
| ------------------------ | ---------------------------------------- | ------------------------------------------------------------ |
| A dialog                 | `Enter`                                  | Press the default button (not inside buttons or text areas)  |
| A dialog                 | `Escape`                                 | Close it with no answer (`'closed'`); the focus goes back    |
| A wizard                 | `Enter` / `Escape`                       | Next (or Finish on the last panel) / Cancel                  |
| The New… template lists  | Arrow keys, `Home` / `End`               | Choose a category or template                                |
| The Output window        | `Ctrl+F`, then `Enter` / `Shift+Enter`   | Find, then go to the next or previous match; `Escape` closes |
| The Output window's tabs | `ArrowLeft` / `ArrowRight`, `Home`/`End` | Switch tabs                                                  |
| Tasks, Notifications     | `Escape`                                 | Close the popup; the focus returns to its status bar button  |

Dialogs trap the focus while they are open. Every button in dialogs, balloons and the status bar
popups is reachable with `Tab`.
