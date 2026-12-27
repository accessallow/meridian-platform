# ADR 041: Procedures side by side

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 035, ADR 040
- **Relates to:** ADR 011, ADR 038

## Context

One procedure ran at a time (ADR 035). With five exercises on five satellites (ADR 040) that was the
wrong limit: a long wait for contact on one satellite kept the operator from helping the others, and
the Exercises menu was disabled meanwhile. An operator looks after several satellites at once. The
simulation could already do it.

## Decision

- **One procedure for each satellite, any number of satellites.** The runner refuses a second one on
  the same satellite. The same procedure can run on two satellites. It keeps the last run of each
  satellite, and `Procedures.runs` gives them to other modules.
- **An editor shows one run of its file:** the one on the satellite in focus, or else one under way, or
  else the last one. Going to another satellite does not hide a run that is under way.
- **An exercise keeps its satellite.** Until its procedure has started, the screen stays with the
  satellite of the exercise, whatever the operator looks at. If the next run is on another satellite
  than the one on show, the button names it: “Run on Heron 1”.
- **A question waits at its run when others are under way:** on its screen, above its steps and in the
  list, with a notification. A dialog would keep the operator from the other satellites, and could take
  a key that was meant for something else as a Go. With only one run the dialog stays.
- **Running Procedures lists them:** satellite, procedure, how far it is, what it waits for, the contact,
  and Hold, Abort and Show. Those that are over stay below until the next run on their satellite.
- **Stop Procedure means the run on the satellite in focus,** or the only one. If that is not clear, it is
  disabled.
- **Each line of the Command Log names its satellite.** The log on an operating screen has only the lines
  of its own satellite.

## Consequences

- There are two ways to be asked, which depend on how many procedures run.
- An exercise cannot be started on a satellite while a procedure runs on it.
- The speed of the clock is the same for all. Fast time for one wait is fast time for every run.
- Stations are not shared out: two satellites can be in contact with the same station at the same time,
  as before (ADR 035).
- The runs start again after a reload, as before.
