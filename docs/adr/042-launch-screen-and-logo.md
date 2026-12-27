# ADR 042: The launch screen and the logo

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 013
- **Relates to:** ADR 030

## Context

Mission Control started with a blue ball, a ring and an orange dot in a rounded tile. The owner found
it cartoonish for an operations console. The image had one set of colours for both themes, and the
splash screen could only set the name below it.

## Decision

- **The logo is a fleet:** three satellites on one orbit around a globe with one meridian marked. The
  owner chose it from ten drawings.
- **There are three drawings of it.** The full one is for the launch screen. The one for the page's icon and
  the website has no grid and bigger satellites. The one of the icon set is made of lines only.
- **One image serves both themes.** The colours are in the SVG with `@media (prefers-color-scheme: dark)`,
  which in an image follows the `color-scheme` of the page. So it follows the theme chosen in Options.
- **`Branding.wordmark` gives the name in two parts.** With it the splash screen is one small block:
  the image and the name side by side, what starts and how far it is below the name, and the progress
  below both. It stands on the page without a frame. A first version, 430 pixels wide with spaced letters,
  looked empty, and a card around it was more than it needed. Without it the splash screen is as before, so
  CRM Studio has not changed.

## Consequences

- The page's icon follows the operating system, since it stands outside the page.
- A PNG as a splash image still has one set of colours.
- `site/logo.svg` is a copy of the small drawing. Whoever changes one changes the other.
