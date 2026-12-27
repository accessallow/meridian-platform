# Mission Control: the plan

Status: **approved 2026-12-26**, with every recommendation in §9. Progress is in `progress.md`.

## 1. What it is

**Meridian Mission Control** is a satellite operations console that runs entirely in the browser.
It is the showcase application for the Meridian Platform: public on GitHub Pages, linked from the
project's website, the GitHub profile and the portfolio.

A visitor is the operator on shift for a small, **fictional** Earth-observation fleet. They watch
the satellites on a globe, follow telemetry, plan ground-station passes, and run command procedures.

**What it must achieve**

1. Look like serious software within ten seconds of opening, with no sign-in and no set-up.
2. Give a visitor a complete story in about three minutes (§3).
3. Use every major part of the platform for a reason an operator would recognise.
4. Reward a developer who opens the source.

**What it is not:** a tool for operating real spacecraft, a tracker with live data, or a multi-user
system. There is no backend. CRM Studio stays as the small teaching sample the Brain Book quotes.

## 2. What is real and what is simulated

The app says this in its About box and on the Welcome view.

| Part                                     | Real or simulated                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| Orbit propagation                        | Real: the SGP4 model, through `satellite.js`                              |
| Passes, day and night, eclipses          | Real calculations from those orbits                                       |
| The fleet, its operator and its stations | Fictional: our own names and orbital elements                             |
| Background satellites (optional, see §9) | Real public elements, from a dated snapshot in the repository             |
| Telemetry, faults and command responses  | Simulated by a seeded model, so the same seed gives the same run          |
| Time                                     | A mission clock that starts at a fixed date; it pauses, and runs at 1–60× |

A fixed mission date matters: SGP4 loses accuracy as elements age, so a snapshot shown at today's
date would become steadily more wrong. It also makes screenshots and tests repeatable.

## 3. The three-minute story

A first visit opens on the running console with a small, dismissible guide offering **Start the
scenario**.

1. **Normal shift.** The fleet turns on the globe and telemetry flows. A pass is in progress.
2. **Something is wrong.** The battery of one satellite drops too fast in eclipse. A limit turns
   yellow, then red; an alarm is raised and a notification appears.
3. **Investigate.** Selecting the alarm selects the satellite, and the globe, telemetry, properties
   and passes all follow. The charts show a heater that never switched off.
4. **Act.** The visitor opens the _Battery recovery_ procedure and runs it. It asks for a go/no-go
   before the critical step, waits for the next contact, and logs every command.
5. **Recovered.** The heater switches off, the battery charges and the alarm clears. The guide
   offers what to try next: float a window, install a plugin, change the theme.

The scenario must also work for someone who ignores the guide: the fault is in the simulation, not
in a slideshow.

## 4. Features and the platform parts they show

| Feature                                                                          | Platform parts                                      |
| -------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Fleet explorer**: satellites › subsystems › telemetry points, with live status | Nodes, tree view, lazy children, context menus      |
| **Globe** (3D) and **Ground Track** (flat map): orbits, stations, coverage       | Window system, lookup, plugged-in rendering         |
| **Telemetry**: live charts and a dense value table with limit colours            | Signals at a steady rate, multi-instance views      |
| **Properties and Navigator** for whatever is selected                            | Global context, property sheets, navigator panels   |
| **Alarms**: a list with acknowledge, shelve and history, and a status bar badge  | Notifications, status bar, context-aware actions    |
| **Passes**: a timeline of contacts per station; plan one with a wizard           | Wizards, progress with cancel, workers              |
| **Procedures**: files with a Steps view and a Source view, and a runner          | Resources, MultiView, undo/redo, save, highlighting |
| **Command log**                                                                  | Output window                                       |
| **Go to** a satellite, station, procedure or point                               | Quick Search                                        |
| **Operator layouts**: Overview, Anomaly, Planning                                | Saved layouts, docking, floating, minimised views   |
| **Units, limits and clock settings**                                             | Options, preferences                                |
| **Plugins installed while it runs** (§6)                                         | Plugin Manager, Native Federation                   |

## 5. Structure

Its own workspace folder, beside CRM Studio, with the `@mc` scope and `mc` selector prefix.

```
projects/mission/model/          @mc/model       types and capabilities: Satellite, Station, Pass, Alarm…
projects/mission/orbit/          @mc/orbit       SGP4, passes, eclipses; pure functions, no Angular
projects/mission/simulation/     @mc/simulation  mission clock, telemetry model, faults, scenario
projects/mission/fleet/          @mc/fleet       fleet explorer, properties, navigator panels
projects/mission/globe/          @mc/globe       3D globe and ground track
projects/mission/telemetry/      @mc/telemetry   charts, value table, limits
projects/mission/alarms/         @mc/alarms      alarm list, badge, history
projects/mission/passes/         @mc/passes      timeline and planning wizard
projects/mission/procedures/     @mc/procedures  the procedure file type, its editors and runner
projects/mission/branding/       @mc/branding    names, icons, tokens, welcome view
projects/mission/app/            @mc/studio      host app (Angular project mission-control)
projects/mission/plugin-debris/  @mc/plugin-debris  a remote plugin
```

- The usual rule holds: these modules depend on platform libraries and `@mc/model`, and meet only
  through its capabilities, Lookup and the registry. `@mc/orbit` is the one shared exception, as a
  library of pure functions.
- **New boundary rules**, with fixtures in the self-test: the platform never imports `@mc/*`, and
  CRM and Mission Control never import each other.
- Telemetry sits behind a `TelemetrySource` capability, so a real feed could replace the simulator.
  That is the architecture's best argument, and the README should say so.

**Libraries to add** (versions checked on npm, 2026-12-26)

| Library                 | Version | Licence | Use                                                   |
| ----------------------- | ------- | ------- | ----------------------------------------------------- |
| `satellite.js`          | 6.0.2   | MIT     | SGP4 (7.x cannot be bundled yet, ADR 032)             |
| `three`, `@types/three` | 0.188.0 | MIT     | The globe, loaded only when the globe opens           |
| `world-atlas`           | 2.0.2   | ISC     | Coastlines (Natural Earth, public domain); build time |
| `topojson-client`       | 3.1.0   | ISC     | Converts the coastlines; build time                   |

Charts are drawn on a canvas of our own: a few line types with limits and gaps, themed from the
tokens. If that grows past a small component, `uplot` (1.6.32, MIT) is the fallback.

The globe is drawn from coastlines in the theme's colours, not a photograph. It looks deliberate in
both themes, downloads quickly, and needs no image credits.

## 6. Plugins

The Plugin Manager is the least common thing this platform does, so the public demo must have it.
Visitors install **Debris Watch** (close approaches to the fleet) and a view, a menu and an alarm
source appear without a reload. A second plugin, a fleet report, is optional.

This needs one change: CRM Studio's catalogue address is fixed to `http://localhost:4311`. Mission
Control reads its catalogue from an address relative to the page, and the deploy build puts the
plugin and its catalogue, with integrity hashes, beside the app.

## 7. Quality bars

| Area          | Bar                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------- |
| First load    | Shell usable before the globe arrives; the initial bundle within the existing 1 MB error budget                  |
| Smoothness    | On a mid-range laptop: globe near 60 fps with the fleet; telemetry updating without main-thread tasks over 50 ms |
| Background    | Drawing stops when a view is hidden or the tab is in the background                                              |
| Accessibility | WCAG 2.2 AA. The canvas views have table equivalents; status is never colour alone; reduced motion is respected  |
| No WebGL      | The globe says so and offers the Ground Track, which needs only a 2D canvas                                      |
| Small screens | A clear "best on a desktop" page with screenshots and a Continue button. A docking IDE on a phone is not a goal  |
| Correctness   | SGP4 checked against published reference vectors; pass times checked against an independent source               |
| Coverage      | `@mc/orbit` and `@mc/simulation` at 90%; thresholds for the rest once they have real code                        |

## 8. Phases

Each phase ends with a green `npm run ci`, an update to `progress.md` beside this file, and a commit.

| Phase                       | Delivers                                                                      | Done when                                                          |
| --------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **M0 Foundation**           | Workspace, boundary rules, branded empty shell, static build under a sub-path | The built app runs from a plain static server at `/some/path/`     |
| **M1 Orbits**               | Model, SGP4, clock, fleet explorer, globe, ground track                       | Selecting a satellite in any view selects it in all of them        |
| **M2 Telemetry and alarms** | Simulator, charts, value table, limits, alarms, badge                         | A seeded fault raises the same alarm at the same mission time      |
| **M3 Operations**           | Passes, planning wizard, procedures and their runner, command log             | A procedure edited in the app runs and changes the simulation      |
| **M4 The story**            | Scenario, guide, layouts, Quick Search, options, performance, accessibility   | An e2e test plays §3 from start to finish: **first release**       |
| **M5 Plugins**              | Debris Watch, the static catalogue, its e2e test                              | The plugin installs from the static build, not only the dev server |
| **M6 Showcase**             | The project website with the live demo, README, screenshots, a short video    | The public links work from a clean browser                         |

M0 proves deployment first because the sub-path, the federation files and the catalogue are where a
static host is most likely to surprise us. M6 gets its own short plan once the app exists.

**If we need to cut:** the second plugin, background satellites, shelving alarms, then the Planning
layout. The story in §3 is never cut.

## 9. Decisions (all approved as recommended)

| #   | Question                                                   | Recommendation                                                                                              |
| --- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1   | The name                                                   | "Meridian Mission Control"                                                                                  |
| 2   | A fictional fleet, or real satellites with made-up health? | Fictional. Inventing faults for a real operator's satellite would be misleading                             |
| 3   | Real background satellites for context?                    | Leave out of the first release (see the CelesTrak risk below)                                               |
| 4   | The repository has no `LICENSE` file                       | Add one before the launch. Without it, others have no clear right to use the code. MIT is the common choice |
| 5   | Where the site lives                                       | GitHub Pages for this repository: website at the root, the app under `/demo/`                               |

## 10. Risks

| Risk                                          | Answer                                                                                                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It looks like a toy or a mock-up              | Real orbital mechanics, a coherent simulation, one complete story rather than many shallow screens                                                                                                            |
| The globe takes over the project              | M1 fixes its scope: coastlines, orbits, stations, day and night, coverage. No terrain or clouds                                                                                                               |
| Live values make the whole UI redraw          | Samples live in ring buffers outside signals; views read one tick signal at a limited rate                                                                                                                    |
| CelesTrak's terms                             | It limits downloads to one per update, and the pages we read cover neither browser (CORS) access nor republishing a snapshot. The app never calls it, and we ship no snapshot until republishing is confirmed |
| 3D cannot be tested well in CI                | Tests check the orbit maths and scene data; one e2e test checks that the globe starts                                                                                                                         |
| CI becomes too slow or runs out of memory     | Measure after M1; if needed, split the GitHub workflow into parallel jobs. No check is dropped                                                                                                                |
| Private work leaking into a public repository | Built from `main` only. Nothing is copied from private branches, which are never pushed                                                                                                                       |

New design decisions become ADRs, starting with one for a second sample application and its
boundaries. Each new ADR also gets its sheet in the Decision Atlas.
