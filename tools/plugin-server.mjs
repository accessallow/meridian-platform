// Serves the separately built remote plugins and their catalogue, as an update centre would.
//   node tools/plugin-server.mjs [--port 4311] [--build]
// The catalogue (`/catalog.json`) lists each plugin with the SHA-384 integrity of its
// `remoteEntry.json`, computed from the built files, so CRM Studio can verify them (ADR 014).
// Missing plugin builds are built first; `--build` rebuilds them.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1] || 4311);

/** The plugins this server publishes. `dist` is the Angular project's browser output. */
export const PLUGINS = [
  {
    project: 'plugin-reports',
    path: 'reports',
    dist: join(rootDir, 'dist/plugin-reports/browser'),
    entry: {
      id: 'crm.reports',
      version: '0.1.0',
      displayName: 'CRM Reports',
      description:
        'A Sales Dashboard with SVG charts, a Reports menu, options and an Insights editor element.',
      provider: 'Meridian',
      licence: {
        name: 'Apache-2.0',
        url: 'https://www.apache.org/licenses/LICENSE-2.0',
        text:
          'Licensed under the Apache License, Version 2.0. You may not use this plugin except in ' +
          'compliance with the License. Distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR ' +
          'CONDITIONS OF ANY KIND, either express or implied.',
      },
      exposedModule: './plugin',
    },
  },
];

function build(project) {
  const ng = join(rootDir, 'node_modules/@angular/cli/bin/ng.js');
  const { status } = spawnSync(process.execPath, [ng, 'build', project], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (status !== 0) process.exit(status ?? 1);
}

/** The descriptor's dependencies, read from the plugin's `plugin.ts`. */
function dependenciesOf(project) {
  const source = readFileSync(join(rootDir, `projects/crm/${project}/src/plugin.ts`), 'utf8');
  const block = /dependencies:\s*{([^}]*)}/.exec(source)?.[1] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/'([^']+)':\s*'([^']+)'/g)].map(([, id, range]) => [id, range]),
  );
}

/** The catalogue for `origin`, with integrity hashes of the current builds. */
export function catalogue(origin) {
  return {
    plugins: PLUGINS.map((plugin) => {
      const remoteEntry = readFileSync(join(plugin.dist, 'remoteEntry.json'));
      const integrity = `sha384-${createHash('sha384').update(remoteEntry).digest('base64')}`;
      return {
        ...plugin.entry,
        dependencies: dependenciesOf(plugin.project),
        remoteEntry: `${origin}/${plugin.path}/remoteEntry.json`,
        integrity,
      };
    }),
  };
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
      response.end(JSON.stringify(catalogue(`http://localhost:${String(port)}`), null, 2));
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
