import { ModuleDescriptor } from './module-descriptor';
import { resolveModules } from './resolver';

/** A terse descriptor for resolver tests. */
function m(id: string, extra: Partial<ModuleDescriptor> = {}): ModuleDescriptor {
  return { id, displayName: id, version: '1.0.0', ...extra };
}

function errors(resolution: ReturnType<typeof resolveModules>) {
  return resolution.diagnostics
    .filter((d) => d.severity === 'error')
    .map((d) => `${d.moduleId}: ${d.code}`);
}

describe('resolveModules', () => {
  describe('ordering and closure', () => {
    it('enables requested modules with their dependencies, dependencies first', () => {
      const r = resolveModules(
        [
          m('app', { dependencies: { ui: '^1.0.0', core: '^1.0.0' } }),
          m('ui', { dependencies: { core: '^1.0.0' } }),
          m('core'),
        ],
        ['app'],
      );
      expect(r.enabled).toEqual(['core', 'ui', 'app']);
      expect(r.diagnostics).toEqual([]);
      expect(r.reasons.get('app')).toBe('requested');
      expect(r.reasons.get('core')).toBe('dependency');
    });

    it('pulls in regular dependencies that were not requested', () => {
      const r = resolveModules([m('a', { dependencies: { b: '*' } }), m('b')], ['a']);
      expect(r.enabled).toEqual(['b', 'a']);
    });

    it('is deterministic: unrelated modules keep their installation order', () => {
      const r = resolveModules([m('z'), m('y'), m('x')], ['x', 'z', 'y']);
      expect(r.enabled).toEqual(['z', 'y', 'x']);
    });

    it('ignores unknown requested ids and duplicate requests', () => {
      const r = resolveModules([m('a')], ['a', 'a', 'ghost']);
      expect(r.enabled).toEqual(['a']);
      expect(r.diagnostics).toEqual([]);
    });

    it('enables nothing when nothing is requested', () => {
      expect(resolveModules([m('a'), m('b')], []).enabled).toEqual([]);
    });
  });

  describe('activation types', () => {
    it('enables autoload modules only when something enabled needs them', () => {
      const known = [
        m('api', { activation: 'autoload' }),
        m('lib', { activation: 'autoload' }),
        m('feature', { dependencies: { api: '^1.0.0' } }),
      ];
      expect(resolveModules(known, ['feature']).enabled).toEqual(['api', 'feature']);
      expect(resolveModules(known, ['api', 'lib']).enabled).toEqual([]);
    });

    it('enables an eager module once all its dependencies are enabled', () => {
      const known = [
        m('navigator'),
        m('reports'),
        m('bridge', {
          activation: 'eager',
          dependencies: { navigator: '^1.0.0', reports: '^1.0.0' },
        }),
      ];
      expect(resolveModules(known, ['navigator']).enabled).toEqual(['navigator']);
      const both = resolveModules(known, ['navigator', 'reports']);
      expect(both.enabled).toEqual(['navigator', 'reports', 'bridge']);
      expect(both.reasons.get('bridge')).toBe('eager');
    });

    it('lets an eager module pull in autoload modules but not unrequested regular ones', () => {
      const known = [
        m('lib', { activation: 'autoload' }),
        m('glue', { activation: 'eager', dependencies: { lib: '*' } }),
        m('needsRegular', { activation: 'eager', dependencies: { off: '*' } }),
        m('off'),
      ];
      expect(resolveModules(known, []).enabled).toEqual(['lib', 'glue']);
    });

    it('does not enable an eager module whose dependency is missing or the wrong version, and does not complain', () => {
      const known = [
        m('base', { version: '1.0.0' }),
        m('e1', { activation: 'eager', dependencies: { ghost: '*' } }),
        m('e2', { activation: 'eager', dependencies: { base: '^2.0.0' } }),
      ];
      const r = resolveModules(known, ['base']);
      expect(r.enabled).toEqual(['base']);
      expect(r.diagnostics).toEqual([]);
    });

    it('chains eager modules', () => {
      const known = [
        m('a'),
        m('e1', { activation: 'eager', dependencies: { a: '*' } }),
        m('e2', { activation: 'eager', dependencies: { e1: '*' } }),
      ];
      expect(resolveModules(known, ['a']).enabled).toEqual(['a', 'e1', 'e2']);
    });

    it('does not enable a requested autoload or eager module directly', () => {
      const known = [
        m('auto', { activation: 'autoload' }),
        m('eager', { activation: 'eager', requires: ['nobody'] }),
      ];
      expect(resolveModules(known, ['auto', 'eager']).enabled).toEqual([]);
    });
  });

  describe('dependency problems', () => {
    it('refuses a module whose dependency is not installed, explaining why', () => {
      const r = resolveModules([m('app', { dependencies: { ghost: '^1.0.0' } })], ['app']);
      expect(r.enabled).toEqual([]);
      expect(r.diagnostics).toEqual([
        {
          moduleId: 'app',
          severity: 'error',
          code: 'missing-dependency',
          message:
            'Module "app" cannot be enabled: it depends on "ghost" ^1.0.0, which is not installed.',
        },
      ]);
    });

    it('refuses a version mismatch', () => {
      const r = resolveModules(
        [m('app', { dependencies: { lib: '^2.0.0' } }), m('lib', { version: '1.4.0' })],
        ['app'],
      );
      expect(r.enabled).toEqual([]);
      expect(r.diagnostics[0]?.message).toBe(
        'Module "app" cannot be enabled: it depends on "lib" ^2.0.0, but version 1.4.0 is installed.',
      );
    });

    it('propagates refusals to dependents, with the whole chain of reasons', () => {
      const known = [
        m('app', { dependencies: { mid: '*' } }),
        m('mid', { dependencies: { base: '*' } }),
        m('base', { dependencies: { ghost: '*' } }),
        m('ok'),
      ];
      const r = resolveModules(known, ['app', 'ok']);
      expect(r.enabled).toEqual(['ok']);
      expect(errors(r)).toEqual([
        'base: missing-dependency',
        'mid: dependency-refused',
        'app: dependency-refused',
      ]);
      expect(r.diagnostics.find((d) => d.moduleId === 'app')?.message).toBe(
        'Module "app" cannot be enabled: it depends on "mid", which cannot be enabled because it depends on "base", which cannot be enabled because it depends on "ghost" *, which is not installed.',
      );
    });

    it('enforces friends', () => {
      const known = [
        m('internal', { friends: ['trusted'] }),
        m('trusted', { dependencies: { internal: '*' } }),
        m('stranger', { dependencies: { internal: '*' } }),
      ];
      const r = resolveModules(known, ['trusted', 'stranger']);
      expect(r.enabled).toEqual(['internal', 'trusted']);
      expect(r.diagnostics.map((d) => d.message)).toEqual([
        'Module "stranger" cannot be enabled: it depends on "internal", which only allows its friends (trusted) to depend on it.',
      ]);
    });

    it('refuses dependency cycles', () => {
      const known = [
        m('a', { dependencies: { b: '*' } }),
        m('b', { dependencies: { c: '*' } }),
        m('c', { dependencies: { a: '*' } }),
        m('self', { dependencies: { self: '*' } }),
        m('free'),
      ];
      const r = resolveModules(known, ['a', 'self', 'free']);
      expect(r.enabled).toEqual(['free']);
      expect(
        r.diagnostics
          .filter((d) => d.code === 'cycle')
          .map((d) => d.moduleId)
          .sort(),
      ).toEqual(['a', 'b', 'c', 'self']);
      expect(r.diagnostics.find((d) => d.moduleId === 'a')?.message).toMatch(
        /dependency cycle: (a → b → c → a|b → c → a → b|c → a → b → c)/,
      );
    });

    it('refuses a module that depends on a cycle', () => {
      const known = [
        m('user', { dependencies: { a: '*' } }),
        m('a', { dependencies: { b: '*' } }),
        m('b', { dependencies: { a: '*' } }),
      ];
      const r = resolveModules(known, ['user']);
      expect(r.enabled).toEqual([]);
      expect(r.diagnostics.find((d) => d.moduleId === 'user')?.code).toBe('dependency-refused');
    });
  });

  describe('descriptor problems', () => {
    it('reports invalid versions and ranges even for modules nobody requested', () => {
      const r = resolveModules(
        [m('bad', { version: 'one' }), m('range', { dependencies: { bad: 'not-a-range' } })],
        [],
      );
      expect(errors(r)).toEqual(['bad: invalid-version', 'range: invalid-range']);
    });

    it('keeps the first of two modules with the same id', () => {
      const r = resolveModules(
        [
          m('dup', { version: '1.0.0' }),
          m('dup', { version: '2.0.0' }),
          m('user', { dependencies: { dup: '^1.0.0' } }),
        ],
        ['user'],
      );
      expect(r.enabled).toEqual(['dup', 'user']);
      expect(r.diagnostics.map((d) => d.message)).toEqual([
        'Module "dup" is installed twice; the copy with version 2.0.0 is ignored.',
      ]);
    });
  });

  describe('provides, requires and recommends', () => {
    const repoApi = m('crm.model', { activation: 'autoload' });

    it('satisfies a requirement with an enabled provider', () => {
      const r = resolveModules(
        [
          repoApi,
          m('explorer', { requires: ['crm.CustomerRepository'] }),
          m('memory', { provides: ['crm.CustomerRepository'] }),
        ],
        ['explorer', 'memory'],
      );
      expect(r.enabled).toEqual(['memory', 'explorer']);
    });

    it('pulls in autoload providers', () => {
      const r = resolveModules(
        [
          m('explorer', { requires: ['Repo'] }),
          m('provider', { activation: 'autoload', provides: ['Repo'] }),
        ],
        ['explorer'],
      );
      expect(r.enabled).toEqual(['provider', 'explorer']);
      expect(r.reasons.get('provider')).toBe('provider');
    });

    it('does not pull in a disabled regular provider, and explains the refusal', () => {
      const r = resolveModules(
        [m('explorer', { requires: ['Repo'] }), m('rest', { provides: ['Repo'] })],
        ['explorer'],
      );
      expect(r.enabled).toEqual([]);
      expect(r.diagnostics[0]?.message).toBe(
        'Module "explorer" cannot be enabled: it requires a provider of "Repo", and no module that can be enabled provides it.',
      );
    });

    it('refuses a requirer when its only provider is refused', () => {
      const r = resolveModules(
        [
          m('explorer', { requires: ['Repo'] }),
          m('provider', { provides: ['Repo'], dependencies: { ghost: '*' } }),
        ],
        ['explorer', 'provider'],
      );
      expect(r.enabled).toEqual([]);
      expect(errors(r)).toEqual(['provider: missing-dependency', 'explorer: missing-provider']);
    });

    it('orders providers before the modules that require them', () => {
      const r = resolveModules(
        [m('explorer', { requires: ['Repo'] }), m('memory', { provides: ['Repo'] })],
        ['explorer', 'memory'],
      );
      expect(r.enabled.indexOf('memory')).toBeLessThan(r.enabled.indexOf('explorer'));
    });

    it('requires an eager module`s capabilities to be available before enabling it', () => {
      const known = [
        m('base'),
        m('glue', { activation: 'eager', dependencies: { base: '*' }, requires: ['Repo'] }),
        m('repo', { activation: 'autoload', provides: ['Repo'] }),
      ];
      expect(resolveModules(known, ['base']).enabled).toEqual(['base', 'repo', 'glue']);
      expect(resolveModules(known.slice(0, 2), ['base']).enabled).toEqual(['base']);
    });

    it('only warns about missing recommendations', () => {
      const r = resolveModules([m('app', { recommends: ['Spellchecker'] })], ['app']);
      expect(r.enabled).toEqual(['app']);
      expect(r.diagnostics).toEqual([
        {
          moduleId: 'app',
          severity: 'warning',
          code: 'missing-recommendation',
          message:
            'Module "app" recommends a provider of "Spellchecker", but no enabled module provides it.',
        },
      ]);
    });

    it('does not warn when a recommendation is provided', () => {
      const r = resolveModules(
        [m('app', { recommends: ['Spellchecker'] }), m('spell', { provides: ['Spellchecker'] })],
        ['app', 'spell'],
      );
      expect(r.diagnostics).toEqual([]);
    });
  });

  it('does not report refusals of modules nobody wanted', () => {
    const r = resolveModules([m('unwanted', { dependencies: { ghost: '*' } }), m('a')], ['a']);
    expect(r.diagnostics).toEqual([]);
  });
});
