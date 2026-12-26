// The static server must behave like a host that serves one folder: nothing outside it.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fileFor } from './static-server.mjs';

const dir = fileURLToPath(new URL('./boundaries', import.meta.url));

test('serves files under the base, and redirects to the folder', () => {
  const file = join(dir, 'check-boundaries.mjs');
  assert.equal(fileFor(dir, '/some/path/', '/some/path/check-boundaries.mjs'), file);
  assert.equal(fileFor(dir, '/some/path/', '/some/path'), 'redirect');
});

test('answers nothing for other paths, folders, missing files and escapes', () => {
  for (const path of [
    '/check-boundaries.mjs',
    '/some/check-boundaries.mjs',
    '/some/path/',
    '/some/path/fixtures',
    '/some/path/missing.js',
    '/some/path/../workspace.mjs',
    '/some/path/%2e%2e/workspace.mjs',
    '/some/path/..%5cworkspace.mjs',
    '/some/path/%',
  ]) {
    assert.equal(fileFor(dir, '/some/path/', path), null, path);
  }
});
