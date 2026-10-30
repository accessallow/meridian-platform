# ADR 023: Minimised views slide in on hover

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 009

## Context

Minimised views slid in only when their side-bar button was clicked. In NetBeans, resting the
pointer on the button is enough, and the view slides out again when the pointer leaves.

## Decision

- **Resting the mouse pointer on the button for 300 ms slides the view in without activating
  it** (`WindowManager.slide(id, { activate: false })`). The focus and the global context stay
  where they were.
- **The view slides out 500 ms after the pointer leaves both the button and the panel**, unless
  it was used in the meantime.
- **Using a peeked view keeps it.** A click on its button, or the focus entering the panel,
  activates it. From then on it behaves like a view slid in by a click: it stays until Escape,
  the button, or the focus leaving.
- A view slid in by a click or the keyboard is never replaced by resting on another button.
- Only mouse pointers peek. Touch and pen have no hover, so a tap is a click.

## Consequences

- Glancing at a minimised view no longer changes the active view or the selection.
- Keyboard and touch use is unchanged.
