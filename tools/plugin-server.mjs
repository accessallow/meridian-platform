// Serves CRM Studio's separately built remote plugins and their catalogue, as an update centre would.
//   node tools/plugin-server.mjs [--port 4311] [--build]
// The catalogue is at `/catalog.json` (tools/plugins.mjs). Missing plugin builds are built first;
// `--build` rebuilds them. Mission Control's plugins are files beside its build instead (ADR 037).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogue, pluginsOf } from './plugins.mjs';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1] || 4311);

const PLUGINS = pluginsOf('crm-studio');

function build(project) {
  const ng = join(rootDir, 'node_modules/@angular/cli/bin/ng.js');
  const { status } = spawnSync(process.execPath, [ng, 'build', project], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (status !== 0) process.exit(status ?? 1);
}

const TYPES = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.map': 'application/json',
  '.html': 'text/html',
};

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  for (const plugin of PLUGINS) {
    if (args.includes('--build') || !existsSync(join(plugin.dist, 'remoteEntry.json'))) {
      build(plugin.project);
    }
  }
  createServer((request, response) => {
    const url = new URL(request.url ?? '/', `http://localhost:${String(port)}`);
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Cache-Control', 'no-cache');
    if (url.pathname === '/catalog.json') {
      response.setHeader('Content-Type', 'application/json');
      response.end(
        JSON.stringify(catalogue(PLUGINS, `http://localhost:${String(port)}/`), null, 2),
      );
      return;
    }
    const plugin = PLUGINS.find((p) => url.pathname.startsWith(`/${p.path}/`));
    const file = plugin && normalize(join(plugin.dist, url.pathname.slice(plugin.path.length + 2)));
    if (
      !plugin ||
      !file ||
      !file.startsWith(plugin.dist + sep) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      response.statusCode = 404;
      response.end('Not found');
      return;
    }
    response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    response.end(readFileSync(file));
  }).listen(port, () => {
    console.log(`Plugin server: http://localhost:${String(port)}/catalog.json`);
  });
}
