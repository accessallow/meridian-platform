// Builds every library in dependency order (each packages against its dependencies' dist output),
// then every application. Pass project names to build only those, e.g. `npm run build -- @meridian/core`.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listWorkspaceProjects, topologicalOrder } from './workspace.mjs';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const ng = join(rootDir, 'node_modules/@angular/cli/bin/ng.js');
const angular = JSON.parse(readFileSync(join(rootDir, 'angular.json'), 'utf8'));

/** Maps a workspace package to its angular.json project name (they differ for applications). */
const angularName = (/** @type {{ root: string }} */ project) =>
  Object.entries(angular.projects).find(([, p]) => p.root === project.root)?.[0];

const requested = new Set(process.argv.slice(2));
const ordered = topologicalOrder(listWorkspaceProjects(rootDir))
  .map((project) => ({ project, name: angularName(project) }))
  .filter(({ name }) => name && (requested.size === 0 || requested.has(name)));

const libraries = ordered.filter(({ name }) => angular.projects[name].projectType === 'library');
const applications = ordered.filter(
  ({ name }) => angular.projects[name].projectType === 'application',
);

for (const { name } of [...libraries, ...applications]) {
  console.log(`\n▶ ng build ${name}`);
  const { status } = spawnSync(process.execPath, [ng, 'build', name], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  if (status !== 0) {
    console.error(`\n✖ Build failed: ${name}`);
    process.exit(status ?? 1);
  }
}
console.log(
  `\nBuilt ${libraries.length} librar${libraries.length === 1 ? 'y' : 'ies'} and ${applications.length} application(s).`,
);
