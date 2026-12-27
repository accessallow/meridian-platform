# Mission Control: progress

Phases from [`00-plan.md`](00-plan.md) §8. A phase is done when `npm run ci` is green and it is
committed.

## M0: Foundation

- [x] `projects/mission/*` in the workspace, with the `@mc` scope, the `mc` prefix and its lint
      rules (ADR 030)
- [x] Boundary rules `platform-not-to-mission` and `applications-apart`, each with a planted
      violation in the self-test; the descriptor check knows the `@mc/` scope
- [x] `@mc/branding`: the name, logo and colours, with contrast checked in both themes
- [x] `@mc/studio`: a branded shell with a Welcome document that says what is simulated
- [x] One production build runs from any folder of a static host; `npm run site:mission` serves it
      at `/demo/`
- [x] e2e against that build at `/some/path/`: no failed requests and none outside the folder, the
      plugin catalogue, the layout after a reload, axe in both themes

**Known limitations**

- The plugin catalogue is empty until M5. Loading a remote plugin from a static host is not proven
  yet, only reading the catalogue.
- The federation build warned that it shared only the Angular entry points the host imports. Settled
  in M5: every entry point is shared.
- Nothing is deployed. GitHub Pages is set up in M6.
- CRM Studio's "starts in under 2 seconds" test failed twice while other e2e tests ran beside it
  (2.0 and 2.8 s), and passed every time on its own. The performance tests now run by themselves,
  after the others.

## M1: Orbits

- [x] `@mc/model`: the capabilities every module meets through, including the mission clock and the
      mission focus (ADR 031)
- [x] `@mc/orbit`: SGP4, checked against published verification vectors; the Sun, eclipses, coverage
- [x] `@mc/simulation`: the fictional fleet and stations, and a clock that starts at a fixed time,
      pauses and runs at ×1, ×10 or ×60
- [x] `@mc/fleet`: the Fleet view as a tree or a table of live positions; live Properties
- [x] `@mc/globe`: the globe and the ground track, in the theme's colours (ADR 032)
- [x] e2e: a satellite selected in the tree, the map, a picker or on the globe itself is selected
      everywhere; the clock; axe in both themes with every view open

**Known limitations**

- Coastlines are coarse (1:110m), and eclipses have no penumbra.
- Names on the map can overlap when satellites and stations are close together.
- Headless browsers draw the globe in software. The frame rate on a real graphics card is measured
  in M4.

## M2: Telemetry and alarms

- [x] `@mc/simulation`: battery, heater, temperatures, attitude and storage of every satellite, in fixed
      steps with seeded noise, and the fault of the story (ADR 033)
- [x] `@mc/telemetry`: the Charts view, the Values table, and a chart of any point as a document
- [x] `@mc/alarms`: limits, the Alarms view, a badge in the status bar and notifications; acknowledge and
      shelve
- [x] `@mc/fleet`: each satellite opens into its subsystems and their live values
- [x] The platform: an overridden entry keeps its module's injector, icon colours, `Lookups.keyed` and
      `canvas[mpPainter]` (ADR 034)
- [x] e2e: the fault raises the same alarm at the same mission time; acknowledging it; axe in both
      themes with alarms and charts open

**Known limitations**

- Alarms and samples start again after a reload.
- A chart goes back three hours of mission time at most.

## M3: Operations

- [x] `@mc/orbit`: passes over ground stations, checked against an independent library
- [x] `@mc/passes`: the timeline and table of passes, and a wizard that books one (ADR 035)
- [x] `@mc/simulation`: commands change the satellite, only while a station is in contact
- [x] `@mc/procedures`: procedure files with a Steps and a Source editor, a runner with go/no-go
      decisions, and the Command Log
- [x] The platform: `fileTemplateWizard`, radio buttons that look chosen only when they are, and wizard
      panels without fields that keep the keyboard
- [x] e2e: the wizard books a pass; an edited procedure survives a reload and repairs the satellite;
      axe in both themes

**Known limitations**

- Bookings, runs and the Command Log start again after a reload. Procedure files are kept.
- Procedures have no branches or loops, on purpose.
- A browser that ran an earlier version has no sample procedures. The Procedures view says so.

## M4: The story (first release)

- [x] The Guide: the story of the plan (§3) as a view that follows the mission (ADR 036)
- [x] The first screen is the running console, with the globe in front
- [x] Layouts for Overview, Anomaly and Planning
- [x] Quick Search for satellites, stations, telemetry points and procedures
- [x] Options: limits, temperature unit and clock format
- [x] A page for small screens, with a way to continue
- [x] Performance on a laptop with integrated graphics (Intel Iris Xe, production build): the shell
      usable after 1.8 s, 48 frames a second in real time and 55 at ×60, no task over 50 ms
- [x] e2e: the story from the first visit to the repaired satellite; search; limits; the small screen;
      axe in both themes for the Guide, the options and the small screen

**Known limitations**

- Temperature is the only measurement with a choice of units.
- The frame rate was measured by hand. CI has no graphics card to measure it on.

## M5: Plugins

- [x] Debris Watch, a remote plugin: a menu, a view of the close approaches of the next six hours, an
      entry in every satellite's context menu, and alarms (ADR 037)
- [x] `AlarmSource`: any module can raise alarms, and the alarm log treats them like its own
- [x] The build puts the plugin and a catalogue with integrity hashes beside the application
- [x] The platform: an installed plugin that was published anew is taken from its catalogue; every
      Angular entry point is shared
- [x] The Guide's story ends with installing the plugin
- [x] e2e: installing it from the static build, its alarm, a reload and disabling it; no second Angular
      is downloaded; axe in both themes

**Known limitations**

- The dev server has no plugins. `npm run site:mission` has.
- Debris is not drawn on the globe or the map.
- The fleet report, the optional second plugin of the plan, was not built.
- Orbits are taken as exact. Real screening works with uncertainties.

## Between M5 and M6: two redesigns

- [x] The Flow view: a running procedure as a live diagram of the satellite (ADR 038)
- [x] The soft globe: discs, alarm badges, contacts and names that do not cover each other (ADR 039)
- [x] Fixed: thin bands around the Earth from outlines that cross 180°, and open sea at the South Pole
- [x] The Ground Track zooms and moves: wheel, drag, keys and buttons
- [x] Fixed: lines that piled up at the edge of a canvas on a screen with a fractional scale
      (`CanvasPainter` in `@meridian/ui`)
- [x] The platform: `DataObject.open({ element })`

**Known limitations**

- The Flow view knows the simulated satellites' telemetry points by id.
- The Ground Track has no alarm badges, and its names can still cover each other.

## Between M5 and M6: operating screens

- [x] Five procedures with a screen each: image downlink, safe mode recovery, eclipse preparation, wheel
      desaturation and debris avoidance (ADR 040)
- [x] `@mc/screens`, `registerScreens` and the line `screen <id>` in a procedure
- [x] The simulation in detail: recorder and radio, wheels and coils, battery cells and forecast, units and
      their order, thrusters and burns
- [x] Mission › Exercises brings a situation about; until then the shift stays quiet
- [x] Hold, Go on and Abort beside the steps
- [x] A workspace from before a sample procedure gets it at startup, once
- [x] Procedures side by side, one on each satellite, with the Running Procedures view (ADR 041)
- [x] e2e: five procedures at the same time
- [x] e2e: an exercise worked through on its screen; axe in both themes for all five

**Known limitations**

- A burn changes the miss distance, but not the orbit on the globe and the map.
- An exercise cannot be undone without a reload.

## M6: Showcase

- [x] The website (`site/`): the demo, the story in pictures and a video, what a module looks like
- [x] `npm run site`, and a workflow that publishes to GitHub Pages after CI has passed on `main`
- [x] `tools/mission/shoot.mjs` records the pictures and the video from the production build
- [x] e2e: the website's links, no other host is asked, axe in both themes, a phone
- [x] The README leads with the website and the demo
- [x] A logo and a launch screen that look the part (ADR 042)
- [x] Push, and turn on GitHub Pages (the owner)
- [x] The public links work from a clean browser

**Known limitations**

- The video shows the story, but none of the operating screens.
