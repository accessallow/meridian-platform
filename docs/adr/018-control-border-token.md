# ADR 018: A control border token that meets 3:1

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 013

## Context

ADR 013 kept the default themes' borders subtle, as desktop IDEs do, and accepted that the edges
of fields, selects and buttons fell short of WCAG 2.2 1.4.11 (3:1 against what surrounds them).
Only the high-contrast themes met it. `color-border` drew both those control edges and the lines
between panels, rows and sections. Darkening it everywhere would meet 1.4.11, but every divider in
a dense workbench would then shout.

1.4.11 asks for 3:1 only for the visual information needed to identify a control. A line between
two panels identifies nothing.

## Decision

- **A new token, `color-control-border`, draws the edges of controls:** text fields, selects,
  text areas, buttons, the Quick Search box, the explorer's choice view, the hover edge of
  property-sheet editors and pressed slide buttons.
  - Light `#808085`, dark `#7c7c84`; black and white in high contrast.
  - These meet 3:1 on the background, surface and chrome colours.
- **`color-border` stays for dividers, frames and gridlines.** It may stay subtle.
- **`CONTRAST_REQUIREMENTS` checks `color-control-border` at 3:1** in every theme, so
  `checkContrast` catches a branding that breaks it.
- Property-sheet editors keep a borderless resting state: the sheet's grid identifies the value
  cell, as in NetBeans, and the edge appears on hover and focus.

## Consequences

- The default themes meet 1.4.11 for controls without losing their restrained look.
- New components must choose: `color-control-border` for anything a user operates,
  `color-border` for structure.
- Native checkboxes and radio buttons keep the browser's own rendering, which meets 3:1.
