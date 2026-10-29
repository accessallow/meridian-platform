# ADR 013: Options, branding and theming

- **Status:** Accepted
- **Date:** 2026-10-30

## Context

Phase 7 builds the specification's sections 9 and 10:

- an Options dialog of categories and sub-tabs contributed in `Options/*`, with keyword search
  and a shared Apply, OK and Cancel transaction over panel controllers;
- typed, signal-backed preferences per module;
- the Appearance, Keymap and General panels;
- a branding overlay that overrides messages, icons, the name, the splash screen, the favicon and
  design tokens;
- light and dark themes, two densities and a high-contrast check.

Two items left open in earlier phases also land here: the "Customize Toolbars" dialog (section 12)
and Quick Search over options.

## Decision

### Preferences

`PreferencesService.forModule(id)` from Phase 1 is the specification's `Preferences.forModule`.
It returns typed `Preference<T>` signals (`get(key, default)`) with `onChange` listeners,
persisted through `StorageService`. No new API was needed. The name stays on the service because
`Preferences` instances are per module.

### The Options dialog (`@meridian/options`)

- **Registration.** `registerOptionsCategories()` fills the `Options` folder: name, icon,
  position and keywords. `registerOptionsPanels()` fills `Options/<category>`; each entry's lazy
  instance is the panel component.
  - Keywords are plain attributes, so search works without loading any panel.
  - A module can add panels to another module's category, or replace a panel by id.
- **The panel component is the controller.** It implements `OptionsPanel` (`load`, `isChanged`,
  `isValid`, `apply`, `cancel`). NetBeans splits controller and component; one class with
  signals is simpler, and the component already holds the edited state.
- **The transaction** covers the panels shown in the dialog. Each loads when first shown, so
  panels never opened cannot have edits.
  - OK and Apply run `apply()` on the changed panels, and only while every shown panel is valid.
    A failure keeps the dialog open with the error.
  - Cancel (or Escape) runs `cancel()` on each shown panel.
- **Layout and search.** The dialog is a CDK dialog: a vertical tablist of categories, the
  category's panels as tabs, and a search box. Search keeps the panels whose category or panel
  name or keywords contain every word typed.
- **Entry points.** The dialog opens from Tools › Options (`Ctrl+Alt+S`) and from a Quick Search
  provider, which opens it at the chosen panel.
- **No cycle.** The dialog gets the categories through its dialog data (`OptionsSource`), so the
  service can load the dialog lazily without an import cycle.
- **Built-in panels:**
  - **Appearance:** theme (system, light, dark), density, font size (11 to 20 px) and high
    contrast.
  - **Keymap:** the profile, and every action's shortcut, recorded by pressing the keys in the
    field. Backspace removes a shortcut, conflicts are shown, and Restore Defaults is offered.
    Edits are user-overlay entries in `Keymaps/<profile>`, which the keybinding service already
    merges, so they persist and reset with the overlay.
  - **General:** the language (from the locales the modules' bundles provide) and "Ask before
    deleting". That option is a `meridian.explorer` preference the explorer reads, so options
    does not depend on the explorer.

### Theming (`@meridian/ui`)

- **Tokens are data.** `tokens.ts` holds the light, dark, high-contrast and comfortable token
  sets as objects. `ThemeStyles` writes the CSS for them, and the branding's overrides, into one
  `<style id="mp-theme-tokens">` in the document head. The same objects drive the contrast check,
  so the check and the CSS cannot drift apart.
- **`ThemeService`** holds the appearance as `meridian.ui` preferences: theme, density, font
  size, high contrast and branding tokens. `ThemeStyles` applies them to the root element as
  `data-mp-theme` (absent for system), `data-mp-density`, `data-mp-contrast="high"` and the font
  size properties.
- **High contrast** is a token set per theme (black and white, strong borders, a yellow focus
  ring in dark).
- **The contrast check.** `checkContrast(tokens)` checks the WCAG 2.2 AA pairs: text and muted,
  danger, warning and accent text at 4.5:1 on every surface, text on the selection, accent text
  on the accent, and focus indicators at 3:1.
  - Unit tests run it on every theme, and the CRM app runs it on its branded tokens.
  - The high-contrast themes also meet 3:1 for control borders. The default themes keep subtle
    borders, as desktop IDEs do; this is a known gap against WCAG 1.4.11 for users who do not
    choose high contrast.

### Branding (`@meridian/shell`)

- **The `Branding` object** gains `version`, `tagline`, `icons`, `splashImage`, `favicon` and
  `tokens` next to `applicationName` and `messages`.
- **The shell applies it at startup:**
  - message overrides, title, favicon and tokens before the platform starts;
  - icons as a `branding` registry layer after the modules, so they win.
- **The splash screen and Help › About** show the name, tagline, version and image.
- **CRM Studio** ships `branding.ts`: a logo as an SVG `data:` URI, a teal accent for both
  themes, and two message overrides. It changes no platform code or bundle.

### Customize Toolbars

View › Customize Toolbars is a `DialogDescriptor` dialog.

- It lists each toolbar with a visibility checkbox, and its buttons with a checkbox and Move
  Up/Down.
- Changes apply at once as user-overlay entries (`hide`/`show`/`setOrder` on `Toolbars/<id>`),
  so they persist and Reset Toolbars undoes them.
- Hidden buttons stay listed, from the overlay's `hidden` ids, so they can be shown again.

## Consequences

- Panels are created lazily. A panel that wants to react to another panel's unapplied edits
  cannot; each applies on its own.
- The Keymap editor records single keystrokes. Chords are still defined in code or in
  `Keymaps/<profile>` entries.
- Branding icons are a registry layer added after startup, so a plugin enabled later could
  override them.
- Only English bundles exist, so the language list shows one entry until a module ships another
  locale.
