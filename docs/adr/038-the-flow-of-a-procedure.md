# ADR 038: The flow of a procedure

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 012, ADR 035
- **Relates to:** ADR 031, ADR 033

## Context

A run of a procedure is the best moment of the demonstration, and it was a list whose rows got check
marks. It did not show what a step does: that a command goes from the operator over a ground station
to the heater, and that the answer comes back the same way. Control rooms show such things as a
diagram of the plant with live values.

The first drafts failed on opposite sides. One had thick pipes and many colours and looked like a toy.
The other was grey, with tables in square boxes, and looked like nothing at all. The owner chose the
design from drawn alternatives.

## Decision

- **A procedure has a third element, Flow,** between Steps and Source. It shows the steps in a column,
  and beside them the operator, the ground station and the equipment of the satellite around its
  computer. A run brings it to the front.
- **`DataObject.open({ element })`** opens a file on one element of its editor, also when the editor is
  open. Without it, a module could open a file but not say how to show it.
- **What moves is what happens.** Dots go along the lines of a command, of telemetry and of power, each
  in its direction. Without contact no telemetry crosses the radio link: the step reads the latest
  values, and the diagram says so. Everything that moves stops with the mission clock, and stays still
  for people who prefer reduced motion.
- **A ring is a value, a halo is attention.** A ring fills with the charge, load or storage of a part. A
  halo in the colour of what is moving marks the part that the step is about. A value beyond its limits
  has a badge and not only another colour.
- **The diagram follows the run a little behind.** Many steps take no time, and nobody would see them.
  Control stays at each for about a second. The line above the steps, the dialog that asks for a
  decision and the Command Log are never late.
- **`plant.ts` describes the equipment as data:** where it is drawn, its telemetry points and its
  commands. What is not described belongs to the computer. A satellite built differently needs another
  description, not another component.
- **The colours are Mission Control's own tokens** (`color-flow-*`), with contrast checked in both
  themes. An application without them gets the colours of its theme.
- **A run tells how long a step waits** (`ProcedureRun.period`), and names the next pass as soon as the
  plan knows it.

## Consequences

- The Steps element still follows a run, for those who want the list.
- The diagram is one image for a screen reader, with a label that says what is wrong. The steps, the
  text below the diagram and the Telemetry view carry the rest.
- The drawing knows the simulated satellites' telemetry points by id. With another source, parts
  without telemetry show a dash.
- The dialog for the decision covers a part of the diagram while it is open.
