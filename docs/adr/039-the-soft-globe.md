# ADR 039: The soft globe

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 032
- **Relates to:** ADR 013, ADR 033, ADR 038

## Context

The first globe was correct and plain: square and round dots with names that covered each other. It
is the first thing a visitor sees, and it said nothing about alarms or contacts. After the Flow view
(ADR 038) it also looked like a part of another application. The owner chose the design from four
drawn alternatives.

## Decision

- **The globe looks like the Flow view.** The Earth is pale, with a soft night and a glow on the side of
  the Sun. A satellite is a round disc with an icon. The one in focus is larger and has a card with its
  name.
- **It shows how the fleet is.** A satellite that is not well has the badge of the Alarms view, an octagon
  or a triangle. The card says which value it is. A line with moving dots joins a satellite and the
  station in contact with it. All of it comes from the capabilities: `AlarmLog`, `TelemetrySource` and
  `CommandLink`.
- **Two canvases.** WebGL draws what is in space: the Earth, the glow and the orbits. A flat canvas above
  it draws the marks and the names (`GlobeMarks`), which keep their size at any zoom. Text is sharper
  there, and the dots of a contact move without drawing the Earth again.
- **Names look for a free place.** `placeLabels` is a plain function: the satellite in focus first, then
  the others, then the stations. A name stays on its side while it can, so it does not jump about. A name
  without room is left out.
- **The colours are tokens** (`color-map-*`). The night is a colour that is multiplied with what it covers,
  on the globe and on the map, so there is one map to paint for day and night.
- **Outlines that cross 180° are drawn past the edge of the map** and again on the other side. Before, three
  of them left thin bands around the whole Earth. Antarctica now reaches the South Pole.
- **The Ground Track zooms, and WebGL has no part in it.** The part of the map on show is a plain value
  (`map-window.ts`), up to 12 times enlarged. The wheel zooms about the pointer, with or without Ctrl.
  Dragging moves the map, and the same is possible with the keys and with buttons in the toolbar.

## Consequences

- The Ground Track has the same colours and marks, without badges and contact lines.
- The canvases say nothing to a screen reader. The Alarms, Passes and Fleet views have the same facts as
  text.
- Without `prefers-reduced-motion` and while a station is in contact, the flat canvas is drawn 30 times a
  second. On a laptop with integrated graphics the globe stays at 60 frames a second, with no task
  over 50 ms.
- A name can disappear for a while in a crowded place. The mark stays, and can be clicked.
- An application that shows the globe must define the `color-map-*` and `color-flow-*` tokens.
