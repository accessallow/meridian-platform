# The showcase: the plan for M6

The project's website, with the running console on it. A visitor comes from a GitHub profile or a
portfolio, has little time, and may never have heard of the NetBeans Platform.

**Done when** the public links work from a clean browser.

## What is published

One folder of files, on GitHub Pages at `https://accessallow.github.io/meridian-platform/`:

| Path            | What                                                                        |
| --------------- | --------------------------------------------------------------------------- |
| `/`             | The website: one page, from `site/`                                         |
| `/demo/`        | Mission Control's production build, with its plugin and catalogue (ADR 037) |
| `/guide-atlas/` | The Field Guide                                                             |
| `/adr-atlas/`   | The Decision Atlas                                                          |
| `/brain-book/`  | The Brain Book                                                              |

`npm run site` puts it together in `dist/site/`. The end-to-end tests of Mission Control run against
exactly that folder.

## The page

The framework comes first, and Mission Control is what proves it.

1. What Meridian is, in one sentence, a button to the demo, and a silent video of about a minute.
2. What the platform brings, by feature, with the library that brings it.
3. The architecture of the platform: its layers, how modules meet, how a plugin arrives.
4. What it looks like in code: an application, a module, and how to run the repository.
5. Mission Control in pictures: the alarm, the procedure, an operating screen, the plugin, each with
   what the platform did for it and a link to the code.
6. The architecture of Mission Control: its modules, and the way of a command there and back. What is
   real and what is simulated.
7. What every change is checked for, and where to read on.

The diagrams are HTML and SVG in the page, drawn from the dependencies in the `package.json` files.
When a library is added or moves to another layer, change them too.

It has no framework, no script it could do without, no tracking, and asks no other host for
anything. Light and dark, WCAG 2.2 AA, and readable on a phone, where the demo is not at its best.

## Pictures and video

`tools/mission/shoot.mjs` plays the story in the production build and records them into
`site/media/`. All of them show the light theme. The mission starts at a fixed time, so they can be made again after any change.

## Publishing

`.github/workflows/pages.yml` runs after CI has passed on `main`, builds the site and publishes it.
Two things only the repository's owner can do:

- **Settings › Pages › Source: GitHub Actions**, once.
- Push. Nothing is pushed without asking.

Afterwards: set the repository's website field, and link the site from the profile and the portfolio.
