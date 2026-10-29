// `npm start`: the plugin server (building the remote plugins if needed) and the CRM Studio dev
// server together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const ng = join(rootDir, 'node_modules/@angular/cli/bin/ng.js');

const children = [
  spawn(process.execPath, [join(rootDir, 'tools/plugin-server.mjs')], {
    cwd: rootDir,
    stdio: 'inherit',
  }),
  spawn(process.execPath, [ng, 'serve', 'crm-studio', '--port', '4200'], {
    cwd: rootDir,
    stdio: 'inherit',
  }),
];

const stop = () => {
  for (const child of children) child.kill();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
for (const child of children) {
  child.on('exit', (code) => {
    stop();
    process.exitCode = code ?? 0;
  });
}
