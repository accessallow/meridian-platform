// Reads the npm-workspace layout so tools agree on what a "project" is.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

/**
 * @typedef {object} WorkspaceProject
 * @property {string} name      npm package name, e.g. '@meridian/core'
 * @property {string} root      posix path relative to the workspace root, e.g. 'projects/platform/core'
 * @property {Record<string, any>} manifest  parsed package.json
 */

/**
 * Lists the workspace projects declared by the root package.json `workspaces` globs.
 * Only the `some/dir/*` glob form is supported, which is all this repository uses.
 *
 * @param {string} rootDir absolute path of the workspace root
 * @returns {WorkspaceProject[]}
 */
export function listWorkspaceProjects(rootDir) {
  const rootManifest = readJson(join(rootDir, 'package.json'));
  /** @type {WorkspaceProject[]} */
  const projects = [];
  for (const pattern of rootManifest.workspaces ?? []) {
    if (!pattern.endsWith('/*') || pattern.slice(0, -2).includes('*')) {
      throw new Error(`Unsupported workspaces glob "${pattern}". Use the "some/dir/*" form.`);
    }
    const parent = pattern.slice(0, -2);
    const parentDir = join(rootDir, parent);
    if (!existsSync(parentDir)) continue;
    for (const entry of readdirSync(parentDir, { withFileTypes: true })) {
      const manifestPath = join(parentDir, entry.name, 'package.json');
      if (!entry.isDirectory() || !existsSync(manifestPath)) continue;
      const manifest = readJson(manifestPath);
      projects.push({ name: manifest.name, root: posix.join(parent, entry.name), manifest });
    }
  }
  return projects.sort((a, b) => a.root.localeCompare(b.root));
}

/**
 * Workspace packages a project declares, split by whether production code may use them.
 *
 * @param {WorkspaceProject} project
 * @param {ReadonlySet<string>} workspaceNames
 */
export function declaredWorkspaceDeps(project, workspaceNames) {
  const pick = (/** @type {Record<string, string> | undefined} */ deps) =>
    Object.keys(deps ?? {}).filter((name) => workspaceNames.has(name));
  const production = new Set([
    ...pick(project.manifest.dependencies),
    ...pick(project.manifest.peerDependencies),
  ]);
  const development = new Set([...production, ...pick(project.manifest.devDependencies)]);
  return { production, development };
}

/**
 * Orders projects so that every project comes after the workspace packages it declares.
 *
 * @param {WorkspaceProject[]} projects
 * @returns {WorkspaceProject[]}
 */
export function topologicalOrder(projects) {
  const byName = new Map(projects.map((p) => [p.name, p]));
  const names = new Set(byName.keys());
  /** @type {WorkspaceProject[]} */
  const ordered = [];
  const state = new Map();
  const visit = (/** @type {WorkspaceProject} */ project, /** @type {string[]} */ trail) => {
    if (state.get(project.name) === 'done') return;
    if (state.get(project.name) === 'visiting') {
      throw new Error(`Workspace dependency cycle: ${[...trail, project.name].join(' -> ')}`);
    }
    state.set(project.name, 'visiting');
    for (const dep of declaredWorkspaceDeps(project, names).production) {
      const target = byName.get(dep);
      if (target) visit(target, [...trail, project.name]);
    }
    state.set(project.name, 'done');
    ordered.push(project);
  };
  for (const project of projects) visit(project, []);
  return ordered;
}

/** @param {string} path */
function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
