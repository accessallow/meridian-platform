# ADR 031: Mission time and mission focus

- **Status:** Accepted
- **Date:** 2026-12-26
- **Relates to:** ADR 007, ADR 009, ADR 010

## Context

Every Mission Control view answers the same two questions: what time is it, and which satellite are
we looking at. If each view answered them for itself, the globe, the map and the property sheet
could disagree.

The platform has the global context: the selection of the active view. It is not quite the answer.
When the operator clicks into a log or selects a ground station, the context no longer holds a
satellite, and a globe that followed it directly would go blank.

## Decision

- **Time comes from a `MissionClock` capability, never from `Date`.** It starts at a fixed date
  (2027-01-15 06:00 UTC), can pause, and runs at ×1, ×10 or ×60. `time` is a signal that changes four
  times a second, for figures and lists. `now()` is exact and not reactive, for animation, so a globe
  drawing 60 frames a second does not make the rest of the interface update 60 times a second.
- **The satellite in question is a `MissionFocus` capability.** It is the last satellite that the
  global context held. Selecting something else does not clear it. Until a satellite has been
  selected, it is the first of the fleet.
- **Views stay ordinary platform views.** The Fleet view is an explorer. The globe and the map are
  not, so they publish the focus as a node through `ViewContext.activatedNodes`. Properties, context
  actions and the menus then work without knowing about the focus.
- **A view publishes a new selection at once, not in an effect.** The click that selects a satellite
  can also activate the view. If the view still published the old satellite at that moment, the
  focus would follow it straight back.
- **The first layout is an override, not a fork.** `mc.studio` contributes attributes to entries
  that platform modules own: a taller `output` area in `Windows/Modes`, and `openAtStartup` for
  Properties in `Windows/Views`. The registry merges them (ADR 007).

## Consequences

- Every run starts with the same sky, so tests can name a satellite's position, and a seeded fault
  can happen at the same mission time in every run.
- A view that should follow the operator reads one capability. It does not need to know which views
  exist.
- The focus and the global context can differ, by design. Actions act on the context, never on the
  focus, so nothing happens to a satellite that is not visibly selected.
- Elements this far from their epoch would be inaccurate for a real satellite. The fleet is
  fictional, and its elements are given for the start of the mission.
