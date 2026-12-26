# ADR 030: A second sample application, built for static hosting

- **Status:** Accepted
- **Date:** 2026-12-26
- **Amends:** ADR 002, ADR 003

## Context

CRM Studio is a good teaching sample: small, familiar, and quoted line by line by the Brain Book.
It is a weak showcase. A form-based business application does not show why anyone needs docking
windows, a live global context or runtime plugins. The project needs an application that does, and
that anyone can open from a link (`docs/mission-control/00-plan.md`).

That raises three questions. Where does a second application live, and what may it import? How does
one build run from a static host such as GitHub Pages, which serves it from a sub-folder, with no
server of ours? And how do we know that it does, when every end-to-end test runs against a dev
server at `/`?

## Decision

- **Meridian Mission Control lives in `projects/mission/*`,** beside `projects/crm/*`, as `@mc/<name>`
  packages with `mc.<name>` module ids and the `mc` selector prefix. The host application is
  `@mc/studio` (Angular project `mission-control`). CRM Studio is unchanged.
- **Two new boundary rules**, each with a planted violation in the self-test:
  - `platform-not-to-mission`: platform code never imports Mission Control.
  - `applications-apart`: CRM Studio and Mission Control never import each other. Something both
    need belongs in a platform library.
- **The descriptor check knows the `@mc/` scope,** so a Mission Control module's dependencies must
  match its `package.json`, as for the other scopes.
- **The page's base is relative:** `<base href="./">`. The bundles, the federation files and the
  plugin catalogue (`plugins/catalog.json`) all resolve against the page, so one build runs from any
  folder without a `--base-href` for each host.
- **Its end-to-end tests run against the production build, served from a sub-folder.**
  `tools/static-server.mjs` serves one folder at `/some/path/` and answers 404 for everything else.
  The tests fail on any failed request, and on any request outside that folder. Playwright
  rebuilds first, so the tests never pass against an old build.

## Consequences

- What the tests check is what gets deployed. A path that assumes `/` fails in CI, not after a
  release.
- Development-only tools, such as the Contribution Inspector, are absent from those tests. CRM
  Studio's tests cover them.
- The page's address must end in a slash, or relative paths resolve one folder too high. Static
  hosts redirect a folder to its slash, and `tools/static-server.mjs` does the same.
- A relative base rules out path-based routing. The platform has no router and does not need it.
- CI does more: two more projects to test and build, and one more production build for the
  end-to-end tests.
