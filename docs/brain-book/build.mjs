// Builds docs/brain-book/index.html from the numbered parts in src/.
//   <code-sample lang="ts" file="name">raw code</code-sample>  -> escaped, highlighted block
//   <code-file src="lighthouse/x.ts" start="text" end="text"></code-file> -> lines of a verified file
// Usage: node docs/brain-book/build.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
const bookDir = here;
const srcDir = path.join(here, 'src');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function dedent(text) {
  const lines = text
    .replace(/^\s*\n/, '')
    .replace(/\s+$/, '')
    .split('\n');
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(indent)).join('\n');
}

function block(code, lang, file) {
  const caption = file
    ? `<span class="file">${escape(file)}</span>`
    : `<span class="file">${lang}</span>`;
  return (
    `<figure class="code"><figcaption>${caption}<button class="copy" type="button">Copy</button></figcaption>` +
    `<pre><code class="language-${lang}">${escape(code)}</code></pre></figure>`
  );
}

function slice(src, start, end, until) {
  const lines = readFileSync(path.join(bookDir, src), 'utf8').replace(/\r/g, '').split('\n');
  if (!start) return lines.join('\n').trimEnd();
  const from = lines.findIndex((l) => l.includes(start));
  if (from < 0) throw new Error(`${src}: start "${start}" not found`);
  let to = lines.length - 1;
  if (until) {
    to = lines.findIndex((l, i) => i > from && l.includes(until)) - 1;
    if (to < 0) throw new Error(`${src}: until "${until}" not found`);
    while (!lines[to]?.trim()) to--;
  } else if (end) {
    to = lines.findIndex((l, i) => i >= from && l.includes(end));
    if (to < 0) throw new Error(`${src}: end "${end}" not found`);
  }
  return dedent(lines.slice(from, to + 1).join('\n'));
}

const attr = (attrs, name) => attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1];

let html = readdirSync(srcDir)
  .filter((f) => /^\d+-.*\.html$/.test(f))
  .sort()
  .map((f) => readFileSync(path.join(srcDir, f), 'utf8'))
  .join('\n');

html = html.replace(/<code-sample([^>]*)>([\s\S]*?)<\/code-sample>/g, (_, attrs, code) =>
  block(dedent(code), attr(attrs, 'lang') ?? 'ts', attr(attrs, 'file')),
);
html = html.replace(/<code-file([^>]*)><\/code-file>/g, (_, attrs) => {
  const src = attr(attrs, 'src');
  const code = slice(
    src,
    attr(attrs, 'start')?.replaceAll('&quot;', '"'),
    attr(attrs, 'end'),
    attr(attrs, 'until'),
  );
  return block(code, src.endsWith('.json') ? 'json' : 'ts', `${src} ✓ compiled`);
});

writeFileSync(path.join(bookDir, 'index.html'), html);
console.log('wrote', path.join(bookDir, 'index.html'), Math.round(html.length / 1024), 'KB');
