# ADR 026: No pop-out windows yet

- **Status:** Accepted
- **Date:** 2026-10-31
- **Relates to:** ADR 009, ADR 021

## Context

NetBeans can undock a window into a separate operating-system window. In a browser that means
`window.open` and moving the view's elements into the new document. The view's code would keep
running, but the platform assumes one document in several places:

- Menus, context menus, dialogs, tooltips and drag previews are CDK overlays attached to the main
  document. Opened from a popped-out view, they would appear in the main window, at the wrong
  place.
- Virtual lists and floating windows measure themselves with `ResizeObserver`s created in the
  main window, which do not see a second window resize.
- Global key bindings listen on the main document.
- Browsers open windows only in response to a click, so pop-outs could not be restored after a
  reload.

Making all of this work would mean giving each window its own overlay container, viewport ruler
and key handling, and creating views with the injector of the window they are in.

## Decision

Do not offer pop-out windows for now. In-page floating windows cover moving a view out of the
layout. They can be moved and resized with the mouse and the keyboard (ADR 021), and they keep
menus, dialogs and the theme working.

## Consequences

- Every window-system operation works the same way for every view, with full accessibility.
- Users cannot place a view on a second monitor.
- A future pop-out needs per-document overlays (a CDK `OverlayContainer` and `ViewportRuler` per
  window), observers created from the target window, forwarded key bindings, and a placeholder
  in the layout for a view that is out. It should be marked `@experimental` until it does.
