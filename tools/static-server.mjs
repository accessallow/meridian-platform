// Serves a built application from a sub-folder, as a static host such as GitHub Pages would:
//   node tools/static-server.mjs --project mission-control --base /demo/ --port 4331 [--build]
//   node tools/static-server.mjs --site [--base /demo/] [--build]     the public website instead
// Nothing outside the folder is served and unknown paths are 404s, so a build that assumes it
// lives at the root fails here first (ADR 030). A missing build is built; `--build` rebuilds.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
};

/**
 * The file a request is for, `'redirect'` for the folder without its slash, or null (a 404).
 *
 * @param {string} dir       absolute folder of the build
 * @param {string} base      the URL folder it is served from, e.g. `/demo/`
 * @param {string} pathname  the requested path
 */
export function fileFor(dir, base, pathname) {
  if (`${pathname}/` === base) return 'redirect';
  if (!pathname.startsWith(base)) return null;
  let path;
  try {
    path = decodeURIComponent(pathname.slice(base.length));
  } catch {
    return null;
  }
  const file = normalize(join(dir, path === '' || path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const rootDir = fileURLToPath(new URL('..', import.meta.url));
  const args = process.argv.slice(2);
  const option = (/** @type {string} */ name, /** @type {string} */ fallback) =>
    args.includes(name) ? (args[args.indexOf(name) + 1] ?? fallback) : fallback;
  const project = option('--project', 'mission-control');
  const base = option('--base', '/demo/');
  const port = Number(option('--port', '4331'));
  const site = args.includes('--site');
  const dir = site ? join(rootDir, 'dist/site') : join(rootDir, 'dist', project, 'browser');

  if (args.includes('--build') || !existsSync(join(dir, 'index.html'))) {
    const command = site
      ? [join(rootDir, 'tools/site.mjs'), ...args.filter((arg) => arg === '--build')]
      : [join(rootDir, 'tools/build.mjs'), project];
    const { status } = spawnSync(process.execPath, command, {
      cwd: rootDir,
      stdio: 'inherit',
    });
    if (status !== 0) process.exit(status ?? 1);
  }

  createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', `http://localhost:${String(port)}`);
    const file = fileFor(dir, base, pathname);
    if (file === 'redirect') {
      response.writeHead(301, { Location: base }).end();
    } else if (file === null) {
      response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    } else {
      response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
      response.setHeader('Cache-Control', 'no-cache');
      response.end(readFileSync(file));
    }
  }).listen(port, () => {
    console.log(`${site ? 'The website' : project}: http://localhost:${String(port)}${base}`);
  });
}
