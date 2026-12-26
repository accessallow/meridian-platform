// A static catalogue must name files that are there, with their real hashes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { catalogue, dependenciesOf, PLUGINS, pluginsOf, publishPlugins } from './plugins.mjs';

/** A copy of a plugin whose build is two small files. */
function planted(/** @type {string} */ dir) {
  const plugin = { ...PLUGINS[1], dist: join(dir, 'plugin') };
  mkdirSync(plugin.dist);
  writeFileSync(join(plugin.dist, 'remoteEntry.json'), '{"name":"planted"}');
  writeFileSync(join(plugin.dist, 'index.html'), 'a hint');
  return plugin;
}

test('publishes the plugins and their catalogue beside the application', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'plugins-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const plugin = planted(dir);
  const app = join(dir, 'app');
  mkdirSync(join(app, 'plugins', 'old'), { recursive: true });

  publishPlugins([plugin], app);

  const { plugins } = JSON.parse(readFileSync(join(app, 'plugins/catalog.json'), 'utf8'));
  assert.equal(plugins.length, 1);
  assert.equal(plugins[0].remoteEntry, 'debris/remoteEntry.json');
  const file = readFileSync(join(app, 'plugins', plugins[0].remoteEntry));
  assert.equal(
    plugins[0].integrity,
    `sha384-${createHash('sha384').update(file).digest('base64')}`,
  );
  assert.ok(!existsSync(join(app, 'plugins/debris/index.html')));
  assert.ok(!existsSync(join(app, 'plugins/old')));
});

test('says what is missing instead of publishing half of it', () => {
  assert.throws(
    () => publishPlugins([{ ...PLUGINS[1], dist: join(tmpdir(), 'not-there') }], tmpdir()),
    /Build plugin-debris first/,
  );
});

test('names absolute addresses for a server of its own', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'plugins-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const { plugins } = catalogue([planted(dir)], 'http://localhost:4311/');
  assert.equal(plugins[0].remoteEntry, 'http://localhost:4311/debris/remoteEntry.json');
});

test('every plugin has a host, and its dependencies come from its descriptor', () => {
  assert.deepEqual(
    pluginsOf('mission-control').map((p) => p.entry.id),
    ['mc.debris'],
  );
  for (const plugin of PLUGINS) assert.ok(dependenciesOf(plugin)['meridian.core'], plugin.project);
});
