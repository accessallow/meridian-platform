// Builds docs/adr-atlas/index.html, the Decision Atlas: a visual companion to docs/adr/.
// Concatenates the numbered parts in src/, generates the revision map, the index and the jump menu
// from the ADRS table below, and embeds Brain Book screenshots (src="img:name.png") as data URIs.
// Usage: npm run adr-atlas. npm run adr-atlas:check (--check) fails, without writing, when
// index.html is out of date with src/; CI runs it. A new ADR needs a row in ADRS and a sheet in src/.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, 'src');
const imgDir = join(here, '..', 'brain-book', 'img');
const outFile = join(here, 'index.html');

const ADRS = [
  [
    1,
    'Record architecture decisions',
    '2026-10-29',
    'G',
    'Every significant choice gets a short, numbered ADR that is never renumbered or rewritten.',
  ],
  [
    2,
    'Workspace layout and toolchain',
    '2026-10-29',
    'G',
    'One Angular CLI + npm workspace. Live sources in development; TypeScript held at 6.0.',
  ],
  [
    3,
    'Module boundary enforcement',
    '2026-10-29',
    'G',
    'dependency-cruiser turns NetBeans class-loader privacy into a CI gate with seven rules.',
  ],
  [
    4,
    'Native Federation for runtime plugins',
    '2026-10-29',
    'G',
    'Remote plugins share the host’s Angular, CDK, RxJS and platform singletons.',
  ],
  [
    5,
    'Testing strategy',
    '2026-10-29',
    'G',
    'Vitest boots real modules, Playwright covers the browser, one ordered npm run ci gate.',
  ],
  [
    6,
    'Angular conventions',
    '2026-10-29',
    'G',
    'Standalone, zoneless, OnPush, signals and inject(), with a lint rule behind each.',
  ],
  [
    7,
    'Core API refinements',
    '2026-10-29',
    'P',
    'msg() is data, every lookup is reactive, registries merge by rule, failed modules roll back.',
  ],
  [
    8,
    'Actions, key bindings and the shell',
    '2026-10-29',
    'P',
    'Actions are lazy metadata, menus are data, keys go view → scope → global.',
  ],
  [
    9,
    'The window system',
    '2026-10-29',
    'P',
    'The layout is pure immutable data. Views move between modes and are never re-created.',
  ],
  [
    10,
    'Nodes, explorer views and the property sheet',
    '2026-10-29',
    'P',
    'Nodes are signals plus a lookup; one row controller drives four explorer views.',
  ],
  [
    11,
    'Dialogs, wizards, progress, output, notifications',
    '2026-10-30',
    'P',
    'Root services, signal descriptors, string results, async wizards and cancellable tasks.',
  ],
  [
    12,
    'Resources, DataObjects, MultiView, savables, undo',
    '2026-10-30',
    'P',
    'One handle per path, one DataObject per file, editor elements along the MIME chain.',
  ],
  [
    13,
    'Options, branding and theming',
    '2026-10-30',
    'P',
    'Panels are their own controllers, tokens are data, branding is an overlay.',
  ],
  [
    14,
    'Plugins, the catalogue and the federation loader',
    '2026-10-30',
    'P',
    'Allow-listed catalogues, hash-checked entries, live install, update and uninstall.',
  ],
  [
    15,
    'The CRM Studio modules',
    '2026-10-30',
    'P',
    'Ten modules that meet only through crm.model, Lookup and registry folders.',
  ],
  [
    16,
    'Storage fallback, accessibility, performance',
    '2026-10-30',
    'P',
    'IndexedDB can no longer hang startup; axe and 2-second budgets run in CI.',
  ],
  [
    17,
    'Every node gets its standard actions',
    '2026-10-30',
    'R',
    'Context menus end with Cut, Copy, Paste, Delete, Rename, Refresh, Properties as allowed.',
  ],
  [
    18,
    'A control border token that meets 3:1',
    '2026-10-31',
    'R',
    'Controls get a 3:1 edge; dividers stay quiet.',
  ],
  [
    19,
    'View parts keep state; trees keep expansion',
    '2026-10-31',
    'R',
    'Any part of a view saves state with the layout. Trees remember what was open.',
  ],
  [
    20,
    'Large lists, notification history, mnemonics',
    '2026-10-31',
    'R',
    'Virtual icon view and Output, a centre that survives reloads, Alt+letter buttons.',
  ],
  [
    21,
    'Saved text, renamed editors, keyboard floating',
    '2026-10-31',
    'R',
    'Undo to saved is clean, editors follow renames, floating windows move by keyboard.',
  ],
  [
    22,
    'A two-pane Contribution Inspector',
    '2026-10-31',
    'R',
    'A themed registry browser in the style of the NetBeans System FileSystem view.',
  ],
  [
    23,
    'Minimised views slide in on hover',
    '2026-10-31',
    'R',
    'Peek after 300 ms of hover without activating; out 500 ms after leaving.',
  ],
  [
    24,
    'Recording two-step shortcuts',
    '2026-10-31',
    'R',
    'A second key within 2 s records a chord; overlapping first steps are conflicts.',
  ],
  [
    25,
    'Syntax highlighting',
    '2026-10-31',
    'R',
    'A coloured copy under a transparent text area. No editor dependency.',
  ],
  [
    26,
    'No pop-out windows yet',
    '2026-10-31',
    'R',
    'Second browser windows would break overlays, observers and keys. Floating panels instead.',
  ],
  [
    27,
    'Tab indents in the Source editor',
    '2026-10-31',
    'R',
    'Tab indents, Shift+Tab outdents, Escape then Tab leaves.',
  ],
  [
    28,
    'Restored tabs, renamed nodes, themed checks',
    '2026-10-31',
    'R',
    'Tabs show their file before they exist; check boxes come from the theme.',
  ],
  [
    29,
    'Fields size from the border box',
    '2026-11-01',
    'R',
    'Every field in a form is one height.',
  ],
  [
    30,
    'A second sample application',
    '2026-12-26',
    'R',
    'Mission Control joins CRM Studio, and one build runs from any folder of a static host.',
  ],
  [
    31,
    'Mission time and mission focus',
    '2026-12-26',
    'R',
    'One clock and one satellite in question, which every Mission Control view follows.',
  ],
  [
    32,
    'Drawing the Earth',
    '2026-12-26',
    'R',
    'SGP4 positions on a WebGL globe and a flat map, both drawn from the theme.',
  ],
  [
    33,
    'Telemetry and alarms',
    '2026-12-26',
    'R',
    'A simulation in fixed steps, and alarms at the same mission time in every run.',
  ],
  [
    34,
    'What the second application asked of the platform',
    '2026-12-26',
    'R',
    'An entry belongs to the module that contributed its instance, and three small additions.',
  ],
  [
    35,
    'Passes, commands and procedures',
    '2026-12-26',
    'R',
    'Procedures are text files that the application edits and runs, by mission time.',
  ],
  [
    36,
    'The Guide, layouts, and settings',
    '2026-12-27',
    'R',
    'A guide that watches the mission instead of scripting it, and layouts for each kind of work.',
  ],
  [
    37,
    'Plugins beside a static build',
    '2026-12-27',
    'R',
    'A plugin installs from plain files beside the application, and any module may raise alarms.',
  ],
  [
    38,
    'The flow of a procedure',
    '2026-12-27',
    'R',
    'A running procedure as a live diagram: what moves on the screen is what happens.',
  ],
  [
    39,
    'The soft globe',
    '2026-12-27',
    'R',
    'Discs, badges, contacts and names that make room for each other, on a pale Earth.',
  ],
  [
    40,
    'Operating screens',
    '2026-12-27',
    'R',
    'A procedure names the screen it is run on, and an exercise gives it something to do.',
  ],
  [
    41,
    'Procedures side by side',
    '2026-12-27',
    'R',
    'One procedure for each satellite at the same time, in a list, with questions that wait.',
  ],
  [
    42,
    'The launch screen and the logo',
    '2026-12-27',
    'R',
    'Three satellites on one orbit, in one image for both themes, beside the name in two parts.',
  ],
];
// [from, to, kind]: a = amends, i = implements, r = relates to
const EDGES = [
  [14, 4, 'i'],
  [17, 10, 'a'],
  [18, 13, 'a'],
  [19, 9, 'a'],
  [19, 10, 'a'],
  [20, 10, 'a'],
  [20, 11, 'a'],
  [21, 9, 'a'],
  [21, 12, 'a'],
  [22, 7, 'a'],
  [23, 9, 'a'],
  [24, 13, 'a'],
  [25, 12, 'a'],
  [26, 9, 'r'],
  [26, 21, 'r'],
  [27, 12, 'a'],
  [27, 25, 'a'],
  [28, 9, 'a'],
  [28, 13, 'a'],
  [28, 18, 'a'],
  [28, 19, 'a'],
  [28, 21, 'a'],
  [29, 13, 'a'],
  [29, 18, 'a'],
  [30, 2, 'a'],
  [30, 3, 'a'],
  [31, 7, 'r'],
  [31, 9, 'r'],
  [31, 10, 'r'],
  [32, 13, 'r'],
  [32, 14, 'r'],
  [32, 30, 'r'],
  [33, 10, 'r'],
  [33, 11, 'r'],
  [33, 31, 'r'],
  [34, 7, 'a'],
  [34, 13, 'r'],
  [34, 31, 'r'],
  [35, 11, 'r'],
  [35, 12, 'r'],
  [35, 31, 'r'],
  [35, 33, 'r'],
  [36, 9, 'a'],
  [36, 13, 'r'],
  [36, 31, 'r'],
  [36, 33, 'r'],
  [36, 35, 'r'],
  [37, 14, 'a'],
  [37, 4, 'r'],
  [37, 30, 'r'],
  [37, 33, 'r'],
  [37, 36, 'r'],
  [38, 12, 'a'],
  [38, 35, 'a'],
  [38, 31, 'r'],
  [38, 33, 'r'],
  [39, 32, 'a'],
  [39, 13, 'r'],
  [39, 33, 'r'],
  [39, 38, 'r'],
  [40, 35, 'a'],
  [40, 31, 'r'],
  [40, 33, 'r'],
  [40, 38, 'r'],
  [41, 35, 'a'],
  [41, 40, 'a'],
  [41, 11, 'r'],
  [41, 38, 'r'],
  [42, 13, 'a'],
  [42, 30, 'r'],
];
const VOLS = {
  G: ['Volume I', 'Ground rules', '001–006 · day one, before any code'],
  P: ['Volume II', 'The platform, phase by phase', '007–016 · one sheet per build phase'],
  R: ['Volume III', 'Revisions', '017–042 · follow-ups after real use'],
};

const pad = (n) => String(n).padStart(3, '0');
const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---- Revision map ----
const X0 = 40,
  STEP = 1080 / 38,
  BASE = 330;
const x = (n) => +(X0 + (n - 1) * STEP).toFixed(1);
const inDeg = {},
  revisedBy = {},
  revises = {};
for (const [f, t, k] of EDGES) {
  inDeg[t] = (inDeg[t] || 0) + 1;
  (revisedBy[t] ||= []).push([f, k]);
  (revises[f] ||= []).push([t, k]);
}
const verb = { a: 'amends', i: 'implements', r: 'relates to' };
let arcs = '';
for (const [f, t, k] of [...EDGES].sort((a, b) => Math.abs(b[0] - b[1]) - Math.abs(a[0] - a[1]))) {
  const xl = x(Math.min(f, t)),
    xr = x(Math.max(f, t));
  const rx = (xr - xl) / 2,
    ry = Math.min(rx, 290);
  const cls = k === 'a' ? 'lna' : k === 'i' ? 'lnr dash' : 'lns';
  const extra =
    k === 'r' ? ' style="stroke:var(--ink-soft);stroke-dasharray:2 4;stroke-width:1.8"' : '';
  arcs += `<path d="M${xl} ${BASE} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${xr} ${BASE}" class="${cls}"${extra} data-a="${f}" data-b="${t}"><title>${pad(f)} ${verb[k]} ${pad(t)}</title></path>`;
}
let nodes = '';
for (const [n, title, date, vol] of ADRS) {
  const r = 7 + 2.2 * (inDeg[n] || 0);
  const cls = vol === 'G' ? 'bx' : vol === 'P' ? 'bxa' : 'bxr';
  let cap = `<b>${pad(n)} · ${esc(title)}</b> · ${date}`;
  if (revises[n]) cap += ' · ' + revises[n].map(([t, k]) => `${verb[k]} ${pad(t)}`).join(', ');
  if (revisedBy[n]) cap += ' · revised by ' + revisedBy[n].map(([f]) => pad(f)).join(', ');
  nodes += `<a class="arc-node" href="#adr-${pad(n)}" data-n="${n}" data-cap="${esc(cap)}" aria-label="ADR ${pad(n)}: ${esc(title)}"><circle cx="${x(n)}" cy="${BASE}" r="${r.toFixed(1)}" class="${cls}"/><text x="${x(n)}" y="372" text-anchor="middle" class="tms" style="fill:var(--ink)">${pad(n)}</text></a>`;
}
const days = [
  ['29 Oct', 1, 10],
  ['30 Oct', 11, 17],
  ['31 Oct', 18, 28],
  ['1 Nov', 29, 29],
];
let brackets = '';
for (const [label, a, b] of days) {
  const l = x(a) - 14,
    r = x(b) + 14;
  brackets += `<path d="M${l} 384 V392 H${r} V384" class="ln" style="stroke-width:1"/><text x="${((l + r) / 2).toFixed(1)}" y="410" text-anchor="middle" class="td" style="font-size:12px">${label}</text>`;
}
const arcSvg = `<svg class="dwg" id="arcmap" viewBox="0 0 1160 420" role="group" aria-label="Revision map of the 29 ADRs">
<line x1="20" x2="1140" y1="${BASE}" y2="${BASE}" class="lns"/>
<g class="arcs">${arcs}</g>
<g>${nodes}</g>
<g>${brackets}</g>
<g transform="translate(24 20)"><circle cx="6" cy="6" r="6" class="bx"/><text x="18" y="10" class="ts">Vol. I</text><circle cx="72" cy="6" r="6" class="bxa"/><text x="84" y="10" class="ts">Vol. II</text><circle cx="140" cy="6" r="6" class="bxr"/><text x="152" y="10" class="ts">Vol. III</text></g>
</svg>`;

// ---- Index and jump menu ----
let index = '';
for (const v of ['G', 'P', 'R']) {
  const [k, name, sub] = VOLS[v];
  index += `<div><h3>${k} · ${name} <small>${sub}</small></h3><div class="cards">`;
  for (const [n, title, , , line] of ADRS.filter((a) => a[3] === v)) {
    const chips = (revises[n] || [])
      .map(
        ([t, kk]) =>
          `<span class="chip rv">${kk === 'a' ? 'Δ' : kk === 'i' ? '⇢' : '~'} ${pad(t)}</span>`,
      )
      .join('');
    index += `<a class="card" href="#adr-${pad(n)}"><span class="n">${pad(n)}</span><span class="t">${esc(title)}</span><span class="d">${esc(line)}</span>${chips ? `<span class="r">${chips}</span>` : ''}</a>`;
  }
  index += `</div></div>`;
}
const jump = ADRS.map(
  ([n, t]) => `<option value="adr-${pad(n)}">${pad(n)} · ${esc(t)}</option>`,
).join('\n      ');

// ---- Assemble ----
let html = readdirSync(srcDir)
  .filter((f) => /^\d+-.*\.html$/.test(f))
  .sort()
  .map((f) => readFileSync(join(srcDir, f), 'utf8').replaceAll('\r', ''))
  .join('\n');
html = html
  .replace('<!--ARC-->', arcSvg)
  .replace('<!--INDEX-->', index)
  .replace('<!--JUMP-->', jump);
const used = new Set();
html = html.replace(/src="img:([a-z-]+\.png)"/g, (_, name) => {
  used.add(name);
  return `src="data:image/png;base64,${readFileSync(join(imgDir, name)).toString('base64')}"`;
});
for (const n of ADRS.map((a) => pad(a[0]))) {
  if (!html.includes(`id="adr-${n}"`)) throw new Error(`missing sheet ${n}`);
}
if (process.argv.includes('--check')) {
  if (readFileSync(outFile, 'utf8').replaceAll('\r', '') !== html) {
    console.error('docs/adr-atlas/index.html is out of date: run npm run adr-atlas and commit it.');
    process.exitCode = 1;
  } else console.log('The Decision Atlas is up to date.');
} else {
  writeFileSync(outFile, html);
  console.log(`wrote ${outFile}: ${(html.length / 1024).toFixed(0)} KB, ${used.size} screenshots`);
}
