# ADR 035: Passes, commands and procedures

- **Status:** Accepted
- **Date:** 2026-12-26
- **Relates to:** ADR 011, ADR 012, ADR 031, ADR 033

## Context

The operator has to act: see when a satellite can be reached, reserve a ground station, and send
commands. In real operations nobody types commands into the dark. They follow a written procedure,
which says what to check, when to ask for a decision and what must be true afterwards. The
demonstration needs all of this to change the simulation, and not to be a slideshow.

## Decision

- **Passes are computed, not stored.** `passesOver` in `@mc/orbit` finds the moments at which a
  satellite stands highest over a station, and then where it crosses the horizon limit. It agrees
  with an independent library to within two seconds. The simulation's contacts use the same
  elevation, now on the ellipsoid rather than a sphere, so a pass and the contact begin together.
- **The search takes a station at a time** and lets the page breathe in between. It reports how far
  it is and can be stopped. That is enough: a day of the fleet takes well under a second, so a
  worker would only add a second copy of the orbit code.
- **A booking reserves a station.** A station serves one satellite at a time and needs two minutes to
  turn. Bookings remind the operator. They do not limit the simulation: a satellite in view of a
  station is in contact, booked or not.
- **`CommandLink` is a capability.** It says which station is in contact, and sends. A command takes
  effect at the next step of the simulation, so a run with the same commands at the same times is
  the same run. A satellite can refuse one.
- **A procedure is a text file, one step to a line:** `note`, `check`, `wait`, `confirm`, `send` and
  `verify`. It can be read aloud, compared, and written without the editor. A procedure names no satellite;
  it runs on the one in focus.
- **The Steps editor edits the text.** Each change replaces, adds, moves or removes one line. The
  Source shows the same document, comments survive, and undo is the platform's. The parser says
  what is wrong with a line, next to it.
- **The runner works by mission time and never guesses.** A step that does not come out ends the run.
  `confirm` asks for a go or no-go. A run keeps the steps it started with, whatever happens to the
  file. One procedure runs at a time.
- **Every command goes through the command log,** an Output tab, whether a procedure or a person
  sent it.
- **The platform gains `fileTemplateWizard`,** so that a module can offer a New… template for its own
  file type.
- **Two faults of the platform are repaired for everyone.** Radio buttons no longer all look chosen
  while none of their group is. A wizard panel without fields takes the focus itself, so Escape and
  the other keys keep working.

## Consequences

- The story of the fault has an end: the procedure that repairs it is a file the visitor can open,
  change and run.
- A real ground segment could take the simulator's place behind `CommandLink`.
- Grammar mistakes show while editing. Procedures have no branches or loops, on purpose.
- Bookings, runs and the log live in memory. A reload starts the shift again. Procedure files are
  saved in the browser.
- Workspaces from before this version have no `/Procedures` folder. The Procedures view says so.
