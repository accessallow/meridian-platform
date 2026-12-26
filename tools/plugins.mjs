// The remote plugins of this workspace and their catalogues (ADR 014, ADR 037). A catalogue lists
// each plugin with the SHA-384 integrity of its `remoteEntry.json`, computed from the built files.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const distOf = (/** @type {string} */ project) => join(rootDir, 'dist', project, 'browser');

const APACHE = {
  name: 'Apache-2.0',
  url: 'https://www.apache.org/licenses/LICENSE-2.0',
  text:
    'Licensed under the Apache License, Version 2.0. You may not use this plugin except in ' +
    'compliance with the License. Distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR ' +
    'CONDITIONS OF ANY KIND, either express or implied.',
};

/**
 * @typedef {object} Plugin
 * @property {string} host     the Angular project of the application it is made for
 * @property {string} project  its own Angular project
 * @property {string} root     its folder
 * @property {string} path     the folder of its files, beside the catalogue
 * @property {string} dist     its browser build
 * @property {Record<string, unknown>} entry  its catalogue entry, but for what is computed
 */

/** @type {readonly Plugin[]} */
export const PLUGINS = [
  {
    host: 'crm-studio',
    project: 'plugin-reports',
    root: 'projects/crm/plugin-reports',
    path: 'reports',
    dist: distOf('plugin-reports'),
    entry: {
      id: 'crm.reports',
      version: '0.1.0',
      displayName: 'CRM Reports',
      description:
        'A Sales Dashboard with SVG charts, a Reports menu, options and an Insights editor element.',
      provider: 'Meridian',
      licence: APACHE,
      exposedModule: './plugin',
    },
  },
  {
    host: 'mission-control',
    project: 'plugin-debris',
    root: 'projects/mission/plugin-debris',
    path: 'debris',
    dist: distOf('plugin-debris'),
    entry: {
      id: 'mc.debris',
      version: '0.1.0',
      displayName: 'Debris Watch',
      description:
        'Finds debris that will pass close to the fleet: a Debris menu, a view of the next six hours, and alarms.',
      provider: 'Meridian',
      licence: {
        name: 'MIT',
        url: 'https://opensource.org/license/mit',
        text: readFileSync(join(rootDir, 'LICENSE'), 'utf8'),
      },
      exposedModule: './plugin',
    },
  },
];

/** @param {string} host */
export const pluginsOf = (host) => PLUGINS.filter((plugin) => plugin.host === host);

/**
 * The descriptor's dependencies, read from the plugin's `plugin.ts`.
 * @param {Plugin} plugin
 */
export function dependenciesOf(plugin) {
  const source = readFileSync(join(rootDir, plugin.root, 'src/plugin.ts'), 'utf8');
  const block = /dependencies:\s*{([^}]*)}/.exec(source)?.[1] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/'([^']+)':\s*'([^']+)'/g)].map(([, id, range]) => [id, range]),
  );
}

/**
 * The catalogue of `plugins`, with integrity hashes of the current builds.
 * @param {readonly Plugin[]} plugins
 * @param {string} base  what comes before each plugin's folder: `''` for beside the catalogue
 */
export function catalogue(plugins, base) {
  return {
    plugins: plugins.map((plugin) => {
      const remoteEntry = readFileSync(join(plugin.dist, 'remoteEntry.json'));
      return {
        ...plugin.entry,
        dependencies: dependenciesOf(plugin),
        remoteEntry: `${base}${plugin.path}/remoteEntry.json`,
        integrity: `sha384-${createHash('sha384').update(remoteEntry).digest('base64')}`,
      };
    }),
  };
}

/**
 * Puts the built plugins of an application and their catalogue beside its build, in `plugins/`,
 * for a host that serves nothing but files.
 * @param {readonly Plugin[]} plugins
 * @param {string} dir  the browser build of the application
 */
export function publishPlugins(plugins, dir) {
  const target = join(dir, 'plugins');
  for (const { project, dist } of plugins) {
    if (!existsSync(join(dist, 'remoteEntry.json'))) throw new Error(`Build ${project} first.`);
  }
  rmSync(target, { recursive: true, force: true });
  for (const plugin of plugins) {
    cpSync(plugin.dist, join(target, plugin.path), {
      recursive: true,
      // Its page is only a hint for who serves it alone.
      filter: (source) => basename(source) !== 'index.html',
    });
  }
  writeFileSync(join(target, 'catalog.json'), JSON.stringify(catalogue(plugins, ''), null, 2));
}
