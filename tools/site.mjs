// Puts the public website together in dist/site (docs/mission-control/01-showcase.md):
//   node tools/site.mjs [--build]
// The page from site/, Mission Control under demo/, and the three illustrated books. A missing build
// of Mission Control is built; `--build` rebuilds it.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const at = (/** @type {string} */ path) => join(rootDir, path);
const demo = at('dist/mission-control/browser');
const target = at('dist/site');

if (process.argv.includes('--build') || !existsSync(join(demo, 'plugins/debris'))) {
  const { status } = spawnSync(process.execPath, [at('tools/build.mjs'), 'mission-control'], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (status !== 0) process.exit(status ?? 1);
}

rmSync(target, { recursive: true, force: true });
cpSync(at('site'), target, { recursive: true });
cpSync(demo, join(target, 'demo'), { recursive: true });
// Under their own names, because they link to each other.
for (const book of ['guide-atlas', 'adr-atlas', 'brain-book']) {
  cpSync(at(`docs/${book}`), join(target, book), {
    recursive: true,
    filter: (source) => !['src', 'build.mjs'].includes(basename(source)),
  });
}
// GitHub Pages would otherwise leave out files whose names start with an underscore.
writeFileSync(join(target, '.nojekyll'), '');
console.log(`The website is in ${target}`);
