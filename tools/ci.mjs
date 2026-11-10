// The full quality gate. CI runs it from .github/workflows/ci.yml; other providers run
// `npm ci && npm run e2e:install && npm run ci`.
// A phase is done only when this passes.
import { spawnSync } from 'node:child_process';

const steps = [
  'format:check',
  'lint',
  'typecheck',
  'book:check',
  'adr-atlas:check',
  'guide-atlas:check',
  'boundaries:selftest',
  'boundaries',
  'test:coverage',
  'build',
  'e2e',
];

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
for (const step of steps) {
  console.log(`\n━━━ npm run ${step} ━━━`);
  const started = Date.now();
  const { status } = spawnSync(npm, ['run', step], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) {
    console.error(`\n✖ CI failed at "${step}".`);
    process.exit(status ?? 1);
  }
  console.log(`✔ ${step} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
}
console.log('\n✔ All CI checks passed.');
