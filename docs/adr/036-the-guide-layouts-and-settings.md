# ADR 036: The Guide, layouts, and settings of Mission Control

- **Status:** Accepted
- **Date:** 2026-12-27
- **Relates to:** ADR 009, ADR 013, ADR 030, ADR 031, ADR 033, ADR 035

## Context

A visitor gives the demonstration about three minutes. Without help they see a pleasant globe and
leave before the battery of Kestrel 1 raises its alarm, which takes 24 minutes in real time. A
recorded tour would show the story, and prove nothing. The console also needs what an operator
expects of one: layouts for different work, a search that knows the mission, and limits that can be
changed.

## Decision

- **The Guide watches the mission and does not script it.** A step is over when the mission says so:
  the alarm exists, it is selected, the heater is off. It does not matter who did it or how. Steps
  that are over already are passed over. The Guide is a view like any other: it can be moved, closed,
  and opened again from the Help menu.
- **The only thing it changes is the speed of the clock.** Time runs fast while there is nothing to do
  but wait, and in real time while there is something to read or decide. It sets a speed when the need
  changes, so an operator who picks another speed keeps it until then. With the Guide closed, it
  leaves the clock alone.
- **A new shift is a reload.** The mission starts at a fixed time, so that is all it takes.
- **`Procedures` is a capability** with paths, so the Guide can open and run a procedure without
  knowing the file type. It also tells when a run waits for a decision. `AlarmLog` can `show` an alarm.
- **The layouts Overview, Anomaly and Planning are roles** of the window system. A role may now give a
  view another mode than its usual one, `{ view, mode }`: when planning, the map takes the large place.
- **Quick Search providers live with what they find:** satellites, stations, telemetry points and
  procedures, each in its own module.
- **Settings belong to the simulation**, which makes the telemetry. The `limits` and the `display`
  unit of a `TelemetryPoint` are getters over preferences, so every chart, table, alarm and node
  follows without knowing about settings. Values stay in the unit they are measured in; only their
  text is converted. Changed limits must be in order, and stored ones that are not are ignored.
- **Small screens get a page that says what the console is made for,** and a link to continue. It is
  HTML and CSS in `index.html`: the link is its own `:target`, which needs no script and no storage.

## Consequences

- The story takes under two minutes for someone who only follows the buttons, and works for someone who
  does not.
- An end-to-end test plays it from the first visit to the repaired satellite, in the production build.
- A module over real telemetry would bring its own limits and its own options.
- The console still loads behind the small-screen page.
- A satellite chosen in Quick Search shows the Fleet view without activating it. An active view
  brings its own selection, which would be the old one.
- On a laptop with integrated graphics (Intel Iris Xe) the first screen ran at about 50 frames a
  second once loaded, in real time and at ×60, without a task over 50 ms.
