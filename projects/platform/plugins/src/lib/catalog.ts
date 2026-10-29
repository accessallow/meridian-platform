/** A plugin's licence. */
export interface PluginLicence {
  /** For example `'Apache-2.0'`. */
  readonly name: string;
  /** The terms the user accepts before installing. */
  readonly text?: string;
  readonly url?: string;
}

/** One plugin in a catalogue: the `.nbm` and update-centre entry equivalent. */
export interface PluginEntry {
  /** The plugin's module id, e.g. `'crm.reports'`. The loaded module must have this id. */
  readonly id: string;
  /** Semver. The loaded module must have this version. */
  readonly version: string;
  readonly displayName: string;
  readonly description: string;
  readonly provider?: string;
  readonly licence: PluginLicence;
  /** Module ids and semver ranges the plugin needs, as in its module descriptor. */
  readonly dependencies: Readonly<Record<string, string>>;
  /** The Native Federation `remoteEntry.json`, absolute or relative to the catalogue. */
  readonly remoteEntry: string;
  /** The exposed module whose `plugin` (or default) export is the module descriptor. */
  readonly exposedModule: string;
  /** Subresource integrity of the remote entry, e.g. `'sha384-…'`. */
  readonly integrity: string;
  /** The catalogue the entry came from (filled in when loaded). */
  readonly catalogue: string;
}

/** The result of reading a catalogue. */
export interface CatalogueReadResult {
  readonly entries: readonly PluginEntry[];
  /** Why entries were skipped. */
  readonly problems: readonly string[];
}

const ID = /^[A-Za-z][\w-]*(\.[A-Za-z][\w-]*)*$/;
const VERSION = /^\d+\.\d+\.\d+(-[\w.]+)?$/;
const INTEGRITY = /^sha(256|384|512)-[A-Za-z0-9+/]+={0,2}$/;

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

/**
 * Validates a catalogue's JSON (`{ "plugins": [ … ] }`). Remote entries resolve against the
 * catalogue URL and must have the catalogue's origin. Invalid entries are skipped with a
 * reason.
 */
export function readCatalogue(json: unknown, catalogueUrl: string): CatalogueReadResult {
  const problems: string[] = [];
  const plugins = (json as { plugins?: unknown } | null)?.plugins;
  if (!Array.isArray(plugins)) {
    return { entries: [], problems: [`${catalogueUrl} has no "plugins" list.`] };
  }
  const base = new URL(catalogueUrl);
  const entries: PluginEntry[] = [];
  plugins.forEach((raw: unknown, index) => {
    const p = (raw ?? {}) as Record<string, unknown>;
    const where = `${catalogueUrl} plugin ${String(index + 1)}`;
    const id = text(p['id']);
    const version = text(p['version']);
    const remote = text(p['remoteEntry']);
    const integrity = text(p['integrity']);
    const licence = p['licence'] as Partial<PluginLicence> | undefined;
    if (!id || !ID.test(id)) return problems.push(`${where}: invalid id.`);
    if (!version || !VERSION.test(version))
      return problems.push(`${where} (${id}): invalid version.`);
    if (!integrity || !INTEGRITY.test(integrity)) {
      return problems.push(`${where} (${id}): missing or invalid integrity hash.`);
    }
    if (!remote) return problems.push(`${where} (${id}): no remote entry.`);
    let remoteEntry: URL;
    try {
      remoteEntry = new URL(remote, base);
    } catch {
      return problems.push(`${where} (${id}): invalid remote entry URL.`);
    }
    if (remoteEntry.origin !== base.origin) {
      return problems.push(`${where} (${id}): the remote entry is not on the catalogue's origin.`);
    }
    const dependencies = p['dependencies'];
    entries.push({
      id,
      version,
      displayName: text(p['displayName']) ?? id,
      description: text(p['description']) ?? '',
      ...(text(p['provider']) ? { provider: text(p['provider']) ?? '' } : {}),
      licence: {
        name: text(licence?.name) ?? 'Unknown',
        ...(text(licence?.text) ? { text: licence?.text ?? '' } : {}),
        ...(text(licence?.url) ? { url: licence?.url ?? '' } : {}),
      },
      dependencies:
        typeof dependencies === 'object' && dependencies !== null
          ? Object.fromEntries(
              Object.entries(dependencies).filter(
                (e): e is [string, string] => typeof e[1] === 'string',
              ),
            )
          : {},
      remoteEntry: remoteEntry.href,
      exposedModule: text(p['exposedModule']) ?? './plugin',
      integrity,
      catalogue: catalogueUrl,
    });
    return entries.length;
  });
  return { entries, problems };
}

/** Normalises a catalogue URL against `base` for comparisons with the allow-list. */
export function normaliseUrl(url: string, base: string): string {
  return new URL(url, base).href;
}

/** The SRI value of `content` with `algorithm` (`'sha384'` and so on). */
export async function integrityOf(
  content: ArrayBuffer,
  algorithm: 'sha256' | 'sha384' | 'sha512',
): Promise<string> {
  const names = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' } as const;
  const digest = new Uint8Array(await crypto.subtle.digest(names[algorithm], content));
  let binary = '';
  for (const byte of digest) binary += String.fromCharCode(byte);
  return `${algorithm}-${btoa(binary)}`;
}

/** Whether `content` matches the SRI value `integrity`. */
export async function matchesIntegrity(content: ArrayBuffer, integrity: string): Promise<boolean> {
  const algorithm = /^(sha256|sha384|sha512)-/.exec(integrity)?.[1] as
    'sha256' | 'sha384' | 'sha512' | undefined;
  if (!algorithm) return false;
  return (await integrityOf(content, algorithm)) === integrity;
}
