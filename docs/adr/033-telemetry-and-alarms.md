# ADR 033: Telemetry and alarms

- **Status:** Accepted
- **Date:** 2026-12-26
- **Relates to:** ADR 010, ADR 011, ADR 031

## Context

The satellites need health data that changes all the time, and alarms when it goes wrong. The story
of the demonstration is one fault with a cause, so the same thing has to happen in every run, at
×1 and at ×60, on a fast computer and a slow one. There are six satellites with fifteen telemetry
points each. If every sample were a signal, most of the work would be for values nobody is looking at.

## Decision

- **The simulation runs in fixed steps of 2 seconds of mission time.** A clock tick runs as many
  steps as have passed. The noise is a function of the seed, the point and the step, not a random
  number generator, so a run does not depend on when the ticks came.
- **It is a small model, not a recording.** Battery, heater, temperatures and storage follow from
  sunlight, contacts and each other. The fault is one flag: a minute into the shift, Kestrel 1's battery
  heater stays on. The falling charge is a consequence, and turning the heater off will repair it.
- **It starts 100 minutes before the shift,** so the first charts show a whole orbit.
- **Samples live outside the signals.** They are kept for three hours in fixed arrays. One signal,
  `updated`, says that there are new ones. Reading a value inside a `computed` follows it.
- **`TelemetrySource` and `AlarmLog` are capabilities in `@mc/model`.** The charts, the values, the
  Fleet view and the alarms know those, and not the simulation.
- **Alarms are decided sample by sample, not when somebody looks.** The monitor reads every sample
  since it last looked. Three samples in a row beyond a limit raise an alarm, and ten within it clear
  it. An alarm carries the mission time of the first of them, so it is the same in every run.
- **An alarm that gets worse is new again.** It keeps its row and loses its acknowledgement. An
  alarm stays open until it is both over and acknowledged. A shelved one is set aside for some
  minutes of mission time.
- **A state is never only a colour.** Each condition has its own icon shape and its own word. The
  line in a chart keeps its colour when it crosses a limit; the limits are drawn as labelled lines.
- **Charts are one small painter on a canvas.** We need lines, gaps, limits and a crosshair for a few
  thousand samples, which does not justify a chart library. Each chart has a text summary, and the
  Values view shows the numbers as a table.

## Consequences

- An end-to-end test names the minute and second of the alarm.
- At ×60, one tick can bring several samples. The alarms are right all the same, but the Now
  column moves in steps.
- Samples older than three hours of mission time are gone, and a chart cannot go back further.
- The model is plausible, not validated. The Welcome document says that everything is simulated.
- Alarms live in memory. A reload starts the shift again, and with it the alarms.
