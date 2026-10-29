/**
 * Minimal semantic versioning for module specification versions and dependency ranges.
 *
 * Supports `1.2.3` and `1.2.3-pre.1` versions (build metadata is ignored) and npm-style ranges:
 * exact or partial versions (`1.2.3`, `1.2`, `1`), `x`/`*` wildcards, `^` and `~`, the comparators
 * `>`, `>=`, `<`, `<=` and `=`, hyphen ranges (`1.2.3 - 2.0.0`), space-separated intersections and
 * `||` unions. Prerelease versions compare by semver precedence but are not otherwise special-cased.
 */

/** A parsed version. */
export interface Version {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly (string | number)[];
}

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const PARTIAL =
  /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Parses a full version, or returns `null` if it is not valid semver. */
export function parseVersion(text: string): Version | null {
  const m = VERSION.exec(text.trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [],
  };
}

/** Compares two versions by semver precedence: negative, zero or positive. */
export function compareVersions(a: Version, b: Version): number {
  const core = a.major - b.major || a.minor - b.minor || a.patch - b.patch;
  if (core !== 0) return core;
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return b.prerelease.length - a.prerelease.length;
  }
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    if (typeof x === 'number') return -1;
    if (typeof y === 'number') return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

type Operator = '<' | '<=' | '>' | '>=' | '=';
interface Comparator {
  readonly op: Operator;
  readonly version: Version;
}
/** A range is a union of intersections of comparators. An empty intersection matches anything. */
type Range = readonly (readonly Comparator[])[];

/** Returns whether `range` is a valid range expression. */
export function isValidRange(range: string): boolean {
  return parseRange(range) !== null;
}

/** Returns whether `version` satisfies `range`. Invalid input never satisfies. */
export function satisfies(version: string, range: string): boolean {
  const v = parseVersion(version);
  const r = parseRange(range);
  if (!v || !r) return false;
  return r.some((set) => set.every((c) => test(c, v)));
}

function test({ op, version }: Comparator, v: Version): boolean {
  const c = compareVersions(v, version);
  switch (op) {
    case '<':
      return c < 0;
    case '<=':
      return c <= 0;
    case '>':
      return c > 0;
    case '>=':
      return c >= 0;
    case '=':
      return c === 0;
  }
}

function parseRange(text: string): Range | null {
  const sets: Comparator[][] = [];
  for (const part of text.split('||')) {
    const set = parseIntersection(part.trim());
    if (!set) return null;
    sets.push(set);
  }
  return sets;
}

function parseIntersection(text: string): Comparator[] | null {
  const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
  if (hyphen) {
    const from = desugar('>=', hyphen[1] ?? '');
    const to = desugar('<=', hyphen[2] ?? '');
    return from && to ? [...from, ...to] : null;
  }
  const comparators: Comparator[] = [];
  // Allow a space between an operator and its version: ">= 1.2.3".
  const tokens = text
    .replace(/(<=|>=|<|>|=|\^|~)\s+/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
  for (const token of tokens) {
    const m = /^(<=|>=|<|>|=|\^|~)?(.*)$/.exec(token);
    const parsed = desugar((m?.[1] ?? '') as Operator | '^' | '~' | '', m?.[2] ?? '');
    if (!parsed) return null;
    comparators.push(...parsed);
  }
  return comparators;
}

interface PartialVersion {
  readonly major: number | null;
  readonly minor: number | null;
  readonly patch: number | null;
  readonly prerelease: readonly (string | number)[];
}

function parsePartial(text: string): PartialVersion | null {
  const m = PARTIAL.exec(text);
  if (!m) return null;
  const num = (s: string | undefined) => (s === undefined || /^[xX*]$/.test(s) ? null : Number(s));
  const major = num(m[1]);
  const minor = major === null ? null : num(m[2]);
  const patch = minor === null ? null : num(m[3]);
  const full = parseVersion(
    `${String(major ?? 0)}.${String(minor ?? 0)}.${String(patch ?? 0)}${m[4] ? `-${m[4]}` : ''}`,
  );
  return { major, minor, patch, prerelease: full?.prerelease ?? [] };
}

const v = (
  major: number,
  minor: number,
  patch: number,
  prerelease: readonly (string | number)[] = [],
): Version => ({
  major,
  minor,
  patch,
  prerelease,
});

/** Turns one operator and a (possibly partial) version into plain comparators. */
function desugar(op: Operator | '^' | '~' | '', text: string): Comparator[] | null {
  if (text === '' || text === '*' || /^[xX]$/.test(text))
    return op === '<' || op === '>' ? null : [];
  const p = parsePartial(text);
  if (!p) return null;
  const { major, minor, patch, prerelease } = p;
  if (major === null) return [];
  const lower = v(major, minor ?? 0, patch ?? 0, prerelease);
  // The exclusive upper bound of a partial version: 1 -> 2.0.0, 1.2 -> 1.3.0.
  const partialUpper = minor === null ? v(major + 1, 0, 0) : v(major, minor + 1, 0);
  const isPartial = minor === null || patch === null;

  switch (op) {
    case '^': {
      const upper =
        major > 0 || minor === null
          ? v(major + 1, 0, 0)
          : minor > 0 || patch === null
            ? v(0, minor + 1, 0)
            : v(0, 0, patch + 1);
      return [
        { op: '>=', version: lower },
        { op: '<', version: upper },
      ];
    }
    case '~':
      return [
        { op: '>=', version: lower },
        { op: '<', version: partialUpper },
      ];
    case '':
    case '=':
      return isPartial
        ? [
            { op: '>=', version: lower },
            { op: '<', version: partialUpper },
          ]
        : [{ op: '=', version: lower }];
    case '>':
      return [isPartial ? { op: '>=', version: partialUpper } : { op: '>', version: lower }];
    case '>=':
      return [{ op: '>=', version: lower }];
    case '<':
      return [{ op: '<', version: lower }];
    case '<=':
      return [isPartial ? { op: '<', version: partialUpper } : { op: '<=', version: lower }];
  }
}
