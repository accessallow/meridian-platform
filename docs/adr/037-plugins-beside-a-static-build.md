# ADR 037: Plugins beside a static build, and alarms from any module

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** ADR 014
- **Relates to:** ADR 004, ADR 030, ADR 033, ADR 036

## Context

Installing a plugin into a running application is the least common thing this platform does, so the
public demonstration must have it. ADR 014 serves plugins from a server that computes the catalogue
on request. A static host has no such server, and it brings a new problem: each deployment replaces
the files of a plugin, while visitors keep the integrity hash of the day they installed it.

The plugin is Debris Watch. It finds objects that will pass close to the fleet and warns of the
dangerous ones. Until now only telemetry could raise an alarm.

## Decision

- **The plugin is a project like any other,** `projects/mission/plugin-debris` (`@mc/debris`, module
  `mc.debris`), a Native Federation remote that shares `@mc/model` and `@mc/orbit` with the console
  as well as Angular and the platform.
- **The build puts plugins and catalogue beside the application.** `tools/build.mjs` builds the
  plugin with Mission Control, copies it to `plugins/debris/` and writes `plugins/catalog.json` with
  relative addresses and the hashes of those files. `tools/plugins.mjs` lists the plugins of both
  applications. CRM Studio keeps its plugin server.
- **An installed plugin that was published anew is taken from its catalogue.** When the stored entry
  no longer loads, `PluginService.restore()` reads the catalogue. If that lists another hash, it
  loads the present entry and remembers it. The catalogue is still on the allow-list and the hash is
  still checked, so nothing is trusted that was not before.
- **Every Angular entry point is shared,** by the hosts and the remotes (`includeSecondaries` with
  `keepAll`). Before, a build published only what it imported itself, and a plugin that used one more
  entry point would have loaded a second Angular.
- **`AlarmSource` is a capability** that any module may contribute. It reports what needs attention:
  the satellite, a value with its unit and limits, since when, and until when. The alarm log makes
  alarms of the reports of every source, so they can be acknowledged and shelved, they count in the
  status bar and they colour the satellite. When a source is gone, so are its alarms.
- **Debris Watch looks six hours ahead,** half an hour of mission time at a time. It compares
  positions every minute, then narrows each approach down to milliseconds. Below 1 km is an alarm,
  below 5 km a warning, up to 25 km is listed. The objects are invented. The orbits of some were
  fitted to pass the fleet at chosen times; the search finds them like any other.
- **Installing it is the last step of the Guide's story,** and it can be skipped.

## Consequences

- The demonstration needs nothing but a folder of files, with its plugin included.
- An end-to-end test installs the plugin from those files and checks that it downloads no second copy
  of Angular, the platform or the shared Mission Control modules.
- The copies are still in the plugin's folder, for a host that shares less. They cost space on the
  host and are never downloaded here.
- `ng build mission-control` alone leaves an empty catalogue. Use `npm run build` or
  `npm run site:mission`.
- The dev server (`npm run start:mission`) has no plugins, for the same reason.
- A new version of a plugin at the same address is installed at the next start, without asking. A
  catalogue that wants to ask must keep the old files at their own address.
- With Debris Watch installed, a new shift begins with its alarms. The story does not mind them.
- The approach alarms are as good as the orbits: real screening works with uncertainties, which an
  invented catalogue does not have.
