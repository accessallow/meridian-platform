// Self-test for the boundary check: every rule must fire on its fixture, and clean files must pass.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkBoundaries } from './check-boundaries.mjs';

const fixture = fileURLToPath(new URL('./fixtures/workspace', import.meta.url));
const lib = (project, file) => `projects/platform/${project}/src/lib/${file}`;

test('reports exactly the violations planted in the fixture workspace', async () => {
  const violations = await checkBoundaries(fixture);
  const found = violations.map((v) => `${v.rule} ${v.from}`).sort();

  assert.deepEqual(
    found,
    [
      `applications-apart projects/crm/model/src/lib/to-mission.ts`,
      `applications-apart projects/mission/model/src/lib/to-crm.ts`,
      `declared-dependencies-only projects/crm/model/src/lib/to-mission.ts`,
      `declared-dependencies-only projects/mission/model/src/lib/to-crm.ts`,
      `declared-dependencies-only ${lib('beta', 'to-crm.ts')}`,
      `declared-dependencies-only ${lib('beta', 'to-mission.ts')}`,
      `declared-dependencies-only ${lib('beta', 'undeclared.ts')}`,
      `declared-dependencies-only ${lib('beta', 'uses-testing.ts')}`,
      `no-circular ${lib('alpha', 'cycle-a.ts')}`,
      `no-testing-in-production ${lib('beta', 'uses-testing.ts')}`,
      `no-unresolvable ${lib('beta', 'deep-package.ts')}`,
      `package-imports-only ${lib('beta', 'relative-public-api.ts')}`,
      `platform-not-to-crm ${lib('beta', 'to-crm.ts')}`,
      `platform-not-to-mission ${lib('beta', 'to-mission.ts')}`,
      `public-api-only ${lib('beta', 'deep-relative.ts')}`,
    ].sort(),
  );
});

test('explains how to fix an undeclared dependency', async () => {
  const violations = await checkBoundaries(fixture);
  const undeclared = violations.find(
    (v) => v.rule === 'declared-dependencies-only' && v.from === lib('beta', 'undeclared.ts'),
  );
  assert.ok(undeclared);
  assert.match(undeclared.message, /@meridian\/beta does not declare it/);
  assert.match(undeclared.message, /Add "@meridian\/gamma" to peerDependencies/);
});

test('does not change the working directory', async () => {
  const before = process.cwd();
  await checkBoundaries(fixture);
  assert.equal(process.cwd(), before);
});
