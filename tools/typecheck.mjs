// Type-checks every project tsconfig (library, app, spec) and the e2e suite with `tsc --noEmit`.
// Angular template type-checking happens in `npm run build`; this covers spec files and fast feedback.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listWorkspaceProjects } from './workspace.mjs';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const tsc = join(rootDir, 'node_modules/typescript/bin/tsc');

const configs = [
  ...listWorkspaceProjects(rootDir).flatMap((p) =>
    ['tsconfig.lib.json', 'tsconfig.app.json', 'tsconfig.spec.json'].map((f) => join(p.root, f)),
  ),
  'e2e/tsconfig.json',
  // The Brain Book's sample app, so the guide's code keeps compiling.
  'docs/brain-book/lighthouse/tsconfig.json',
].filter((config) => existsSync(join(rootDir, config)));

/** @param {string} config */
function check(config) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [tsc, '--noEmit', '-p', config], { cwd: rootDir });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('close', (code) => resolve({ config, ok: code === 0, output }));
  });
}

const queue = [...configs];
const results = [];
await Promise.all(
  Array.from({ length: Math.min(availableParallelism(), 8) }, async () => {
    for (let config = queue.shift(); config; config = queue.shift())
      results.push(await check(config));
  }),
);

const failed = results.filter((r) => !r.ok);
for (const r of failed) console.error(`\n✖ ${r.config}\n${r.output}`);
console.log(
  `Type-checked ${results.length} tsconfig(s): ${results.length - failed.length} passed, ${failed.length} failed.`,
);
if (failed.length > 0) process.exitCode = 1;
