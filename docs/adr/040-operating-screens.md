# ADR 040: Operating screens

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 035
- **Relates to:** ADR 031, ADR 033, ADR 038

## Context

The Flow view (ADR 038) shows any procedure, and so it cannot show much about one. Sending images to
the ground, slowing the wheels and avoiding debris each need their own instruments: a sky plot, a
constellation, the speeds of four wheels, the choice between burns. A control room has a screen for
each. The satellites of the simulation knew nothing about files, wheels or thrusters, and one shift
with one fault gave no reason to look at such a screen. The owner approved five designs.

## Decision

- **A procedure asks for its screen in a line of its text:** `screen downlink`. It is about the whole
  procedure, as `title` is, and is no step. A name that no screen has is a mistake like any other, and
  the procedure does not run.
- **A screen is a contribution.** `registerScreens` in `@mc/model` puts a component into the registry
  folder `Mission/Screens`, loaded when a procedure asks for it. The component gets one input, the
  satellite. A plugin adds a screen in the same way.
- **The frame belongs to the procedure, the content to the screen.** The Screen element shows the
  steps, the figures at the top and the buttons, and the screen fills the rest. The registration names the
  telemetry points for the top. A procedure with a screen opens on it when it runs; others open on the
  Flow view.
- **The five screens are a module of their own,** `@mc/screens`, made of a small kit: panel, table,
  line chart, readings. They read capabilities and never the simulation.
- **`SatelliteSystems` says what single values cannot:** files, link budget, cells, wheels, units and
  burns, as plain data for each satellite. What a procedure compares is still a telemetry point, so
  charts, limits and alarms work with it.
- **The simulation is made of systems.** `CraftSystems` holds one class each for downlink, attitude, power,
  recovery and manoeuvre. They move in the same fixed steps, take commands and refuse what is out of order:
  wheels are not slowed without coils, and safe mode is not left without heaters.
- **Exercises bring a situation about.** The shift stays quiet until the operator picks one from
  Mission › Exercises. It takes effect in the next step of the simulation, selects the satellite and opens
  the procedure.
- **New samples reach old workspaces.** The starting files are written only into an empty workspace. A
  startup task adds the sample procedures that are newer, and records in the preferences which ones it has
  delivered: each comes once, so what the operator deletes or changes stays that way.
- **Hold and Abort.** A run on hold lets the running step end and waits before the next. Nothing is
  sent while it is on hold.

## Consequences

- The list of telemetry points and commands has grown, and Send Command
  offers every command for every satellite.
- A burn changes how near the debris passes, but not the orbit on the globe and the map. Those come from
  fixed orbital elements.
- An exercise cannot be undone. Reloading starts the shift again.
- Constellation and spectrum are drawn from the link budget with repeatable noise. They are pictures of
  the margin, not received signals.
- The screens are made for a wide window. In a narrow one the panels stand below each other.
- Forecasts of the charge need the orbit some hours ahead. The positions are kept, so an hour of
  simulation still takes about a quarter of a second.
- The console computes the hour and a half before the shift when it starts. With the new systems this takes
  about a quarter of a second longer than before.
