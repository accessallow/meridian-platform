# ADR 029: Fields size from the border box

- **Status:** Accepted
- **Date:** 2026-11-01
- **Amends:** ADR 013, ADR 018

## Context

Forms give their fields `min-block-size: var(--mp-control-height)`, a horizontal padding and a
1px border. Browsers measure a `<select>` from its border box, but text, number and date inputs
from their content box, so the padding and border were added on top. In the customer form, the
selects were 24px high and the text and date fields 28–30px: one form, three heights. Every
form that copied the same rules had the problem, in the platform (Options panels, the Output
find field, file templates) as well as in CRM Studio.

## Decision

- `ThemeStyles` sets `box-sizing: border-box` on every text-like `input`, `select` and
  `textarea` in a `.mp-root` or overlay. Check boxes, radio buttons, ranges, colour and file
  inputs are left alone.
- The rule uses `:where()`, so it has no specificity: a component that sets its own
  `box-sizing` keeps it.
- `min-block-size: var(--mp-control-height)` is therefore the height of the whole field, the
  same as for buttons and selects.

## Consequences

- Fields with the same `min-block-size` are the same height, whatever their type. Text fields
  that were a few pixels taller than the control height are now exactly that height.
- An end-to-end test checks that the customer form's text, select, number and date fields are
  one height.
- Components no longer need to set `box-sizing` on their fields. The ones that do (dialog
  inputs, property editors) are unchanged.
