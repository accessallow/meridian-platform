// Module-boundary check: the build-time equivalent of NetBeans public packages.
// See docs/adr/003-module-boundary-enforcement.md for the rules and their rationale.
import { cruise } from 'dependency-cruiser';
import extractTSConfig from 'dependency-cruiser/config-utl/extract-ts-config';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { declaredWorkspaceDeps, listWorkspaceProjects } from '../workspace.mjs';

const SPEC_FILE = '\\.spec\\.ts$';
const PROJECT = '^projects/([^/]+/[^/]+)/';
const PUBLIC_API = '^projects/[^/]+/[^/]+/src/public-api\\.ts$';

/** Graph rules evaluated by dependency-cruiser. `$1` refers to the importing project's root. */
const RULES = [
  {
    name: 'public-api-only',
    comment:
      'Another project may only be imported through its package name, which resolves to its src/public-api.ts. Everything else is private.',
    severity: 'error',
    from: { path: PROJECT },
    to: { path: '^projects/', pathNot: ['^projects/$1/', PUBLIC_API] },
  },
  {
    name: 'package-imports-only',
    comment:
      'Import another project by its package name (e.g. @meridian/core), never by a relative path into its folder.',
    severity: 'error',
    from: { path: PROJECT },
    to: { path: PUBLIC_API, pathNot: '^projects/$1/', dependencyTypesNot: ['aliased-tsconfig'] },
  },
  {
    name: 'platform-not-to-crm',
    comment: 'Platform code must never depend on application (CRM) code.',
    severity: 'error',
    from: { path: '^projects/platform/' },
    to: { path: '^projects/crm/' },
  },
  {
    name: 'platform-not-to-mission',
    comment: 'Platform code must never depend on application (Mission Control) code.',
    severity: 'error',
    from: { path: '^projects/platform/' },
    to: { path: '^projects/mission/' },
  },
  {
    name: 'applications-apart',
    comment:
      'CRM Studio and Mission Control are separate applications. Share code through a platform library, not between them.',
    severity: 'error',
    from: { path: '^projects/(crm|mission)/' },
    to: { path: '^projects/(crm|mission)/', pathNot: '^projects/$1/' },
  },
  {
    name: 'no-testing-in-production',
    comment: '@meridian/testing is a test harness; only spec files may import it.',
    severity: 'error',
    from: { path: '^projects/', pathNot: [SPEC_FILE, '^projects/platform/testing/'] },
    to: { path: '^projects/platform/testing/' },
  },
  {
    name: 'no-circular',
    comment:
      'Circular imports make modules impossible to enable, disable or load lazily in isolation.',
    severity: 'error',
    from: { path: '^projects/' },
    to: { circular: true },
  },
  {
    name: 'no-unresolvable',
    comment: 'Every import must resolve. A deep import like @meridian/core/src/lib/x does not.',
    severity: 'error',
    from: { path: '^projects/' },
    to: { couldNotResolve: true },
  },
];

/**
 * @typedef {object} BoundaryViolation
 * @property {string} rule
 * @property {string} from     importing file, relative to the workspace root
 * @property {string} to       imported module (resolved path, or the specifier if unresolved)
 * @property {string} message  human-readable explanation and fix
 */

/**
 * Checks the module boundaries of the workspace at `rootDir`.
 *
 * @param {string} rootDir absolute path of the workspace root
 * @returns {Promise<BoundaryViolation[]>}
 */
export async function checkBoundaries(rootDir) {
  const tsConfig = join(rootDir, 'tsconfig.json');
  const projects = listWorkspaceProjects(rootDir);
  // The tsconfig-paths resolver resolves `paths` against the working directory, not the tsconfig.
  const previousCwd = process.cwd();
  process.chdir(rootDir);
  try {
    return await cruiseAndValidate(rootDir, tsConfig, projects);
  } finally {
    process.chdir(previousCwd);
  }
}

/**
 * @param {string} rootDir
 * @param {string} tsConfig
 * @param {import('../workspace.mjs').WorkspaceProject[]} projects
 * @returns {Promise<BoundaryViolation[]>}
 */
async function cruiseAndValidate(rootDir, tsConfig, projects) {
  const result = await cruise(
    ['projects'],
    {
      baseDir: rootDir,
      validate: true,
      ruleSet: { forbidden: RULES },
      tsConfig: { fileName: tsConfig },
      tsPreCompilationDeps: true,
      preserveSymlinks: false,
      exclude: { path: '(^|/)(node_modules|dist)/' },
      doNotFollow: { path: 'node_modules' },
      enhancedResolveOptions: {
        extensions: ['.ts', '.mjs', '.js', '.json'],
        exportsFields: ['exports'],
        conditionNames: ['types', 'import', 'default'],
        mainFields: ['types', 'typings', 'module', 'main'],
      },
    },
    { tsConfig },
    { tsConfig: extractTSConfig(tsConfig) },
  );
  if (typeof result.output === 'string') throw new Error('Unexpected string output from cruise');

  const comments = new Map(RULES.map((r) => [r.name, r.comment]));
  /** @type {BoundaryViolation[]} */
  const violations = result.output.summary.violations.map((v) => ({
    rule: v.rule.name,
    from: v.from,
    to: v.to,
    message:
      v.rule.name === 'no-circular' && v.cycle
        ? `Cycle: ${[v.from, ...v.cycle.map((c) => c.name)].join(' -> ')}. ${comments.get(v.rule.name)}`
        : `${v.from} imports '${v.unresolvedTo ?? v.to}'. ${comments.get(v.rule.name)}`,
  }));

  violations.push(...undeclaredDependencies(result.output.modules, projects));
  return violations.sort((a, b) => a.from.localeCompare(b.from) || a.rule.localeCompare(b.rule));
}

/**
 * A project may import another workspace package only if its package.json declares it
 * (dependencies/peerDependencies; spec files may also use devDependencies).
 *
 * @param {import('dependency-cruiser').IModule[]} modules
 * @param {import('../workspace.mjs').WorkspaceProject[]} projects
 * @returns {BoundaryViolation[]}
 */
function undeclaredDependencies(modules, projects) {
  const names = new Set(projects.map((p) => p.name));
  const owner = (/** @type {string} */ file) =>
    projects.find((p) => file === p.root || file.startsWith(`${p.root}/`));
  /** @type {BoundaryViolation[]} */
  const violations = [];
  for (const module of modules) {
    const source = owner(module.source);
    if (!source) continue;
    const declared = declaredWorkspaceDeps(source, names);
    const allowed = new RegExp(SPEC_FILE).test(module.source)
      ? declared.development
      : declared.production;
    for (const dep of module.dependencies) {
      const target = dep.couldNotResolve ? undefined : owner(dep.resolved);
      if (!target || target === source || allowed.has(target.name)) continue;
      const field = new RegExp(SPEC_FILE).test(module.source)
        ? 'devDependencies'
        : 'peerDependencies';
      violations.push({
        rule: 'declared-dependencies-only',
        from: module.source,
        to: dep.resolved,
        message:
          `${module.source} imports ${target.name}, but ${source.name} does not declare it. ` +
          `Add "${target.name}" to ${field} in ${source.root}/package.json if the dependency is intended.`,
      });
    }
  }
  return violations;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  const rootDir = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const violations = await checkBoundaries(rootDir);
  if (violations.length === 0) {
    console.log('Module boundaries: no violations.');
  } else {
    console.error(`Module boundaries: ${violations.length} violation(s).\n`);
    for (const v of violations) console.error(`  [${v.rule}] ${v.message}\n`);
    process.exitCode = 1;
  }
}
