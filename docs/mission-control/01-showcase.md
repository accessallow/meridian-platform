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

1. What it is, in one sentence, a button to the demo, and a short silent video of the story.
2. The three minutes on shift, in pictures: the alarm, the procedure, an operating screen, the
   plugin.
3. What the platform did for each of them, with a link to the code.
4. What a module looks like: the real descriptor of the plugin, shortened.
5. What is real and what is simulated.
6. Where to read on.

It has no framework, no script it could do without, no tracking, and asks no other host for
anything. Light and dark, WCAG 2.2 AA, and readable on a phone, where the demo is not at its best.

## Pictures and video

`tools/mission/shoot.mjs` plays the story in the production build and records them into
`site/media/`. The mission starts at a fixed time, so they can be made again after any change.

## Publishing

`.github/workflows/pages.yml` runs after CI has passed on `main`, builds the site and publishes it.
Two things only the repository's owner can do:

- **Settings › Pages › Source: GitHub Actions**, once.
- Push. Nothing is pushed without asking.

Afterwards: set the repository's website field, and link the site from the profile and the portfolio.
