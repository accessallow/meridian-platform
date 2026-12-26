# ADR 032: Drawing the Earth

- **Status:** Accepted
- **Date:** 2026-12-26
- **Relates to:** ADR 013, ADR 014, ADR 030

## Context

Mission Control needs positions that are right, and a globe and a map that look deliberate in both
themes. They must not slow the first screen, must work on a machine without WebGL, and must be
usable by someone who cannot see them.

## Decision

- **SGP4 comes from `satellite.js` 6.** Writing our own would be a risk with no benefit. Version 7
  adds a WebAssembly build that imports `node:module` and `node:worker_threads`, which the browser
  bundler cannot resolve, so we stay on 6. `@mc/orbit` wraps it in plain functions and is checked
  against published SGP4 verification vectors.
- **The Sun's position is our own few lines,** from the low-precision formula of the Astronomical
  Almanac. The library's version was 0.22° out at the equinox in our test; ours stays within 0.05°.
- **The globe is `three.js`, used directly.** One class, `GlobeScene`, owns the WebGL objects. One
  directive owns the class, the canvas and the frame loop. The loop stops while the view is hidden, and it
  draws only when a satellite has moved a quarter of a pixel: about once a second in real time, and
  every frame at ×60.
- **Both libraries are bundled, not shared.** The federation configuration skips them, so they stay
  in the lazy chunks of the views that use them. A plugin does not draw on our globe.
- **The Earth is drawn from coastlines, in the theme's colours.** `tools/mission/build-land.mjs` turns
  Natural Earth's 1:110m land (public domain) into a 46 KB module, which is committed. One painter
  draws it for the map and for the globe's texture, so the two always agree. There is no photograph
  to download or credit.
- **Neither view is the only way to see something.** The map needs no WebGL, and the globe says so
  when it cannot start. The map's satellites are real buttons over the canvas, and the Fleet view
  shows every position as a table.

## Consequences

- The initial bundle does not contain `three.js`. Opening the globe loads it.
- A change of theme repaints the globe, because its colours are the design tokens.
- Unit tests cover the geometry, the painters and the views around them. jsdom has no WebGL, so
  end-to-end tests check that the globe starts and that a satellite can be picked on it.
- Coastlines at 1:110m are coarse. Small islands are missing, and zooming in does not add detail.
- The shadow is a cylinder without a penumbra, so a satellite enters eclipse a few seconds from the
  true moment.
- We must watch `satellite.js` for a version whose browser build bundles cleanly.
