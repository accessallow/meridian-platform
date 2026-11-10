// Builds docs/guide-atlas/index.html, the Field Guide: a visual companion to docs/guide/.
// Concatenates the numbered parts in src/, highlights <!--CODE lang title ... --> blocks, draws the
// keyboard heat map and embeds Brain Book screenshots (src="img:name.png") as data URIs.
// Usage: npm run guide-atlas. npm run guide-atlas:check (--check) fails, without writing, when
// index.html is out of date with src/; CI runs it.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, 'src');
const imgDir = join(here, '..', 'brain-book', 'img');
const outFile = join(here, 'index.html');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- Highlighter ----
const KW = new Set(
  (
    'const let var function return import export from class extends implements interface type new await ' +
    'async readonly private protected public static if else for of in true false null undefined this void as typeof throw default track'
  ).split(' '),
);
function highlight(code, lang) {
  if (lang === 'text') return esc(code);
  const re =
    lang === 'bash'
      ? /(#[^\n]*)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|(\B--?[\w-]+(?:=[^\s]*)?)|\b(npm|npx|ng|node)\b/g
      : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$@][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)/g;
  let out = '',
    last = 0,
    m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const t = esc(m[0]);
    if (lang === 'bash') {
      if (m[1]) out += `<span class="c">${t}</span>`;
      else if (m[2]) out += `<span class="s">${t}</span>`;
      else if (m[3]) out += `<span class="n">${t}</span>`;
      else out += `<span class="k">${t}</span>`;
    } else if (m[1]) out += `<span class="c">${t}</span>`;
    else if (m[2]) {
      const isKey = lang === 'json' && /^\s*:/.test(code.slice(m.index + m[0].length));
      out += `<span class="${isKey ? 'm' : 's'}">${t}</span>`;
    } else if (m[3]) out += `<span class="n">${t}</span>`;
    else if (m[4])
      out += KW.has(m[4]) ? `<span class="k">${t}</span>` : `<span class="m">${t}</span>`;
    else out += KW.has(m[5]) ? `<span class="k">${t}</span>` : t;
    last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}
function codeBlocks(html) {
  return html.replace(/<!--CODE (\w+)([^\n]*)\n([\s\S]*?)\n-->/g, (_, lang, title, code) => {
    const label = title.trim() || lang;
    return `<div class="code"><div class="code-bar"><span>${esc(label)}</span><button class="copy" type="button" aria-label="Copy ${esc(label)}">Copy</button></div><pre class="pre">${highlight(code, lang)}</pre></div>`;
  });
}

// ---- Keyboard heat map ----
const HOT = {
  Esc: [
    'max',
    'Shift+Escape: maximize or restore the active window. Escape: close popups, slide windows out, cancel a chord',
  ],
  F2: ['rename', 'F2: Rename'],
  F5: ['refresh', 'F5: Refresh'],
  F6: ['window', 'Ctrl+F6 / Ctrl+Shift+F6: next / previous window'],
  F10: ['menu', 'F10: focus the menu bar; Shift+F10: context menu'],
  Q: ['exit', 'Ctrl+Q: Exit'],
  W: ['close', 'Ctrl+Alt+W: Close; Ctrl+Alt+Shift+W: close all documents'],
  Y: ['redo', 'Ctrl+Y: Redo'],
  I: ['search', 'Ctrl+I: Quick Search'],
  P: ['palette', 'Ctrl+Shift+P: Command Palette'],
  A: ['all', 'Ctrl+A: Select All'],
  S: [
    'save',
    'Ctrl+S: Save; Ctrl+Shift+S: Save All; Ctrl+Alt+S: Options; second key of Ctrl+K Ctrl+S',
  ],
  F: ['find', 'Ctrl+F: Find'],
  K: ['chord', 'Ctrl+K: first key of Ctrl+K Ctrl+S, Keyboard Shortcuts'],
  Z: ['undo', 'Ctrl+Z: Undo; Ctrl+Shift+Z: Redo'],
  X: ['cut', 'Ctrl+X: Cut'],
  C: ['copy', 'Ctrl+C: Copy'],
  V: ['paste', 'Ctrl+V: Paste'],
  N: ['new…', 'Ctrl+Alt+N: New… (Ctrl+N is reserved by the browser)'],
  Del: ['delete', 'Delete: Delete'],
  Menu: ['context', 'Menu key: context menu'],
};
const MOD = new Set(['Ctrl', 'Alt', 'Shift', 'Shift ', 'Alt ', 'Ctrl ']);
const NAV = {
  Home: 'Home / End: first or last tab; splitters',
  End: 'Home / End: first or last tab; splitters',
  '←': 'Arrows: move between tabs; Alt+Shift+arrows reorder; splitters; floating windows',
  '→': 'Arrows: move between tabs; Alt+Shift+arrows reorder',
  '↑': 'Arrows: splitters, floating windows',
  '↓': 'Arrows: splitters, floating windows',
};
const ROWS = [
  [
    ['Esc', 1],
    [null, 0.5],
    ['F1', 1],
    ['F2', 1],
    ['F3', 1],
    ['F4', 1],
    [null, 0.5],
    ['F5', 1],
    ['F6', 1],
    ['F7', 1],
    ['F8', 1],
    [null, 0.5],
    ['F9', 1],
    ['F10', 1],
    ['F11', 1],
    ['F12', 1],
  ],
  [
    ['`', 1],
    ['1', 1],
    ['2', 1],
    ['3', 1],
    ['4', 1],
    ['5', 1],
    ['6', 1],
    ['7', 1],
    ['8', 1],
    ['9', 1],
    ['0', 1],
    ['-', 1],
    ['=', 1],
    ['Bksp', 2],
  ],
  [['Tab', 1.5], ...'QWERTYUIOP'.split('').map((k) => [k, 1]), ['[', 1], [']', 1], ['\\', 1.5]],
  [
    ['Caps', 1.75],
    ...'ASDFGHJKL'.split('').map((k) => [k, 1]),
    [';', 1],
    ["'", 1],
    ['Enter', 2.25],
  ],
  [
    ['Shift', 2.25],
    ...'ZXCVBNM'.split('').map((k) => [k, 1]),
    [',', 1],
    ['.', 1],
    ['/', 1],
    ['Shift ', 2.75],
  ],
  [
    ['Ctrl', 1.25],
    ['Win', 1.25],
    ['Alt', 1.25],
    ['Space', 6.25],
    ['Alt ', 1.25],
    ['Win', 1.25],
    ['Menu', 1.25],
    ['Ctrl ', 1.25],
  ],
];
const NAVROWS = {
  1: [
    ['Ins', 1],
    ['Home', 1],
    ['PgUp', 1],
  ],
  2: [
    ['Del', 1],
    ['End', 1],
    ['PgDn', 1],
  ],
  4: [
    [null, 1],
    ['↑', 1],
    [null, 1],
  ],
  5: [
    ['←', 1],
    ['↓', 1],
    ['→', 1],
  ],
};
const U = 44,
  G = 4,
  PAD = 8;
function key(label, w, x, y) {
  const h = HOT[label],
    nav = NAV[label],
    mod = MOD.has(label);
  const cls = h ? 'key hot' : mod ? 'key mod' : nav ? 'key nav' : 'key';
  const tip = h ? h[1] : nav ? nav : mod ? `${label.trim()}: modifier` : '';
  const W = w * U - G,
    H = U - G;
  let s = `<g class="${cls}">${tip ? `<title>${esc(tip)}</title>` : ''}<rect x="${x}" y="${y}" width="${W}" height="${H}" rx="5"/>`;
  s += `<text x="${x + 7}" y="${y + 16}">${esc(label.trim())}</text>`;
  if (h) s += `<text class="cap" x="${x + 7}" y="${y + H - 7}">${esc(h[0])}</text>`;
  return s + '</g>';
}
let kb = '';
ROWS.forEach((row, r) => {
  const y = PAD + r * U + (r > 0 ? U * 0.3 : 0);
  let x = PAD;
  for (const [label, w] of row) {
    if (label) kb += key(label, w, x, y);
    x += w * U;
  }
  if (NAVROWS[r]) {
    let nx = PAD + 15.5 * U;
    for (const [label, w] of NAVROWS[r]) {
      if (label) kb += key(label, w, nx, y);
      nx += w * U;
    }
  }
});
const kbW = PAD * 2 + 18.5 * U,
  kbH = PAD * 2 + 6 * U + U * 0.3;
const keyboard = `<svg class="dwg kb" viewBox="0 0 ${kbW} ${kbH}" role="img" aria-label="Keyboard heat map of the default shortcuts: Z Y X C V A F N S W Q I P K, Delete, F2, F5, F6, F10, Escape and the Menu key start shortcuts; the cards below list each one.">${kb}</svg>`;

// ---- Assemble ----
let html = readdirSync(srcDir)
  .filter((f) => /^\d+-.*\.html$/.test(f))
  .sort()
  .map((f) => readFileSync(join(srcDir, f), 'utf8').replaceAll('\r', ''))
  .join('\n');
html = codeBlocks(html).replace('<!--KEYBOARD-->', keyboard);
if (/<!--CODE/.test(html)) throw new Error('unprocessed code block');
const used = new Set();
html = html.replace(/src="img:([a-z-]+\.png)"/g, (_, name) => {
  used.add(name);
  return `src="data:image/png;base64,${readFileSync(join(imgDir, name)).toString('base64')}"`;
});
if (process.argv.includes('--check')) {
  if (readFileSync(outFile, 'utf8').replaceAll('\r', '') !== html) {
    console.error(
      'docs/guide-atlas/index.html is out of date: run npm run guide-atlas and commit it.',
    );
    process.exitCode = 1;
  } else console.log('The Field Guide is up to date.');
} else {
  writeFileSync(outFile, html);
  console.log(
    `wrote ${outFile}: ${(html.length / 1024).toFixed(0)} KB, ${used.size} screenshots, ${(html.match(/class="code"/g) || []).length} code blocks`,
  );
}
