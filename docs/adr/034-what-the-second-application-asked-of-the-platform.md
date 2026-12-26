# ADR 034: What the second application asked of the platform

- **Status:** Accepted
- **Date:** 2026-12-26
- **Amends:** ADR 007 (which module an entry belongs to)
- **Relates to:** ADR 013, ADR 031

## Context

A second application was meant to find what the platform got wrong or left out (ADR 030). Building
the telemetry views of Mission Control found one defect and three gaps.

The defect: a registry entry was created in the injector of the _last_ module that contributed to it.
ADR 031 made it normal for an application to override attributes or the position of another
module's entry. As soon as Mission Control moved the Alarms view in the first layout, the view was
created in the application's injector, where its module's own services do not exist, and stayed empty.

## Decision

- **An entry belongs to the module that contributed its instance.** `ResolvedEntry` has an
  `instanceContributor`, and `ModuleManager.injectorFor` uses its injector. Overriding attributes,
  the position or anything else but the instance does not change it. For a link, it is the module of
  the target's instance. An entry without an instance still uses its last contributor.
- **An icon can have a colour of its own.** The `color` attribute of an `Icons` entry is `accent`,
  `danger`, `muted` or `warning`: a design token, so it follows the theme. It is for icons that show a
  state. Their shapes must differ too.
- **`Lookups.keyed([token, object], …)`** is a fixed lookup with capabilities. `AbstractLookup` writes
  signals when it is filled, so it cannot be created in a `computed`, which is where nodes for live
  data are often made.
- **`canvas[mpPainter]` is in `@meridian/ui`.** It keeps a canvas as sharp as the screen, and paints
  again when its size changes or a signal that the painter read changes. The map and the charts both
  use it, and neither should depend on the other.

## Consequences

- An application can rearrange any module's views, menus and actions without breaking them.
- A module that replaces an entry's instance also takes over its injector, as before.
- `injectorFor` still accepts an object with only `contributors`, so existing callers keep working.
- Icons without a colour look as they did.
