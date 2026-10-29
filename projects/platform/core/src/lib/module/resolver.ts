import { isValidRange, parseVersion, satisfies } from '../semver/semver';
import { ModuleDescriptor } from './module-descriptor';

/** Why a module cannot be enabled, or a warning about it. */
export type ModuleDiagnosticCode =
  | 'duplicate-id'
  | 'invalid-version'
  | 'invalid-range'
  | 'missing-dependency'
  | 'version-mismatch'
  | 'not-a-friend'
  | 'dependency-refused'
  | 'missing-provider'
  | 'cycle'
  | 'missing-recommendation'
  | 'activation-failed';

/** A human-readable explanation about one module. */
export interface ModuleDiagnostic {
  readonly moduleId: string;
  readonly severity: 'error' | 'warning';
  readonly code: ModuleDiagnosticCode;
  readonly message: string;
}

/** Why a module is in the enabled set. */
export type EnableReason = 'requested' | 'dependency' | 'provider' | 'eager';

/** The outcome of {@link resolveModules}. */
export interface Resolution {
  /** Modules to enable, dependencies first. */
  readonly enabled: readonly string[];
  /** Why each enabled module is enabled. */
  readonly reasons: ReadonlyMap<string, EnableReason>;
  /** Errors for refused modules, and warnings. */
  readonly diagnostics: readonly ModuleDiagnostic[];
}

/**
 * Works out which modules can be enabled.
 *
 * Requested regular modules are enabled together with everything they depend on, as long as every
 * dependency exists, its version satisfies the range, friend restrictions allow it, and every
 * required capability has a provider. Autoload modules are enabled only when something enabled
 * depends on them or needs a capability only they provide. Eager modules are enabled whenever all
 * their dependencies can be. A refused module refuses everything that depends on it. Cycles are
 * refused. Each refusal gets a diagnostic explaining why.
 *
 * @param known every installed module
 * @param requested ids the application or user wants enabled (regular modules)
 */
export function resolveModules(
  known: readonly ModuleDescriptor[],
  requested: Iterable<string>,
): Resolution {
  const diagnostics: ModuleDiagnostic[] = [];
  const byId = new Map<string, ModuleDescriptor>();
  for (const d of known) {
    if (byId.has(d.id)) {
      diagnostics.push(
        error(
          d.id,
          'duplicate-id',
          `Module "${d.id}" is installed twice; the copy with version ${d.version} is ignored.`,
        ),
      );
    } else {
      byId.set(d.id, d);
    }
  }
  const order = new Map([...byId.keys()].map((id, i) => [id, i]));
  const modules = [...byId.values()];
  const deps = (d: ModuleDescriptor) => Object.entries(d.dependencies ?? {});
  const activation = (d: ModuleDescriptor) => d.activation ?? 'regular';

  /** Refusal reasons, phrased to follow "cannot be enabled: ". */
  const refused = new Map<string, { code: ModuleDiagnosticCode; reason: string }>();
  const refuse = (id: string, code: ModuleDiagnosticCode, reason: string) => {
    if (!refused.has(id)) refused.set(id, { code, reason });
  };

  for (const d of modules) {
    if (!parseVersion(d.version))
      refuse(d.id, 'invalid-version', `its version "${d.version}" is not valid semver`);
    for (const [dep, range] of deps(d)) {
      if (!isValidRange(range))
        refuse(
          d.id,
          'invalid-range',
          `its dependency on "${dep}" has an invalid version range "${range}"`,
        );
    }
  }

  const roots = [...new Set(requested)].filter((id) => {
    const d = byId.get(id);
    return d !== undefined && activation(d) === 'regular';
  });

  let enabled: Set<string>;
  let reasons: Map<string, EnableReason>;
  /** Every module that was part of some attempted enabled set. */
  const attempted = new Set<string>();
  for (;;) {
    ({ enabled, reasons } = closure());
    enabled.forEach((id) => attempted.add(id));
    const before = refused.size;
    check(enabled);
    if (refused.size === before) break;
  }

  /** The enabled set implied by the roots, ignoring refused modules. */
  function closure() {
    const set = new Set<string>();
    const why = new Map<string, EnableReason>();
    const add = (id: string, reason: EnableReason) => {
      const d = byId.get(id);
      if (!d || refused.has(id) || set.has(id)) return;
      set.add(id);
      why.set(id, reason);
      for (const [dep] of deps(d)) add(dep, 'dependency');
    };
    for (const id of roots) add(id, 'requested');

    for (let changed = true; changed;) {
      changed = false;
      // Pull in autoload providers for capabilities nobody enabled provides.
      for (const id of [...set]) {
        for (const token of byId.get(id)?.requires ?? []) {
          if (providers(token, set).length > 0) continue;
          for (const p of modules.filter(
            (m) =>
              activation(m) === 'autoload' && !refused.has(m.id) && m.provides?.includes(token),
          )) {
            if (!set.has(p.id)) {
              add(p.id, 'provider');
              changed = true;
            }
          }
        }
      }
      // Eager modules switch on when everything they need can be enabled.
      for (const d of modules) {
        if (activation(d) !== 'eager' || set.has(d.id) || refused.has(d.id)) continue;
        if (eagerSatisfiable(d, set)) {
          add(d.id, 'eager');
          changed = true;
        }
      }
    }
    return { enabled: set, reasons: why };
  }

  function providers(token: string, set: ReadonlySet<string>): string[] {
    return [...set].filter((id) => byId.get(id)?.provides?.includes(token));
  }

  /** An eager module may pull in autoload modules, but never a regular module nobody requested. */
  function eagerSatisfiable(
    d: ModuleDescriptor,
    set: ReadonlySet<string>,
    seen = new Set<string>(),
  ): boolean {
    if (seen.has(d.id)) return true;
    seen.add(d.id);
    for (const [depId, range] of deps(d)) {
      const dep = byId.get(depId);
      if (!dep || refused.has(depId) || !satisfies(dep.version, range)) return false;
      if (!set.has(depId) && (activation(dep) !== 'autoload' || !eagerSatisfiable(dep, set, seen)))
        return false;
    }
    return (d.requires ?? []).every(
      (token) =>
        providers(token, set).length > 0 ||
        modules.some(
          (m) => activation(m) === 'autoload' && !refused.has(m.id) && m.provides?.includes(token),
        ),
    );
  }

  function check(set: ReadonlySet<string>): void {
    for (const id of set) {
      const d = byId.get(id);
      if (!d) continue;
      for (const [depId, range] of deps(d)) {
        const dep = byId.get(depId);
        if (!dep) {
          refuse(
            id,
            'missing-dependency',
            `it depends on "${depId}" ${range}, which is not installed`,
          );
        } else if (refused.has(depId)) {
          const cause = refused.get(depId)?.reason ?? '';
          refuse(
            id,
            'dependency-refused',
            `it depends on "${depId}", which cannot be enabled because ${cause}`,
          );
        } else if (!satisfies(dep.version, range)) {
          refuse(
            id,
            'version-mismatch',
            `it depends on "${depId}" ${range}, but version ${dep.version} is installed`,
          );
        } else if (dep.friends && !dep.friends.includes(id)) {
          refuse(
            id,
            'not-a-friend',
            `it depends on "${depId}", which only allows its friends (${dep.friends.join(', ')}) to depend on it`,
          );
        }
      }
      for (const token of d.requires ?? []) {
        if (providers(token, set).length === 0) {
          refuse(
            id,
            'missing-provider',
            `it requires a provider of "${token}", and no module that can be enabled provides it`,
          );
        }
      }
    }
    for (const cycle of cycles(set)) {
      for (const id of cycle) {
        refuse(
          id,
          'cycle',
          `it is part of a dependency cycle: ${[...cycle, cycle[0]].join(' → ')}`,
        );
      }
    }
  }

  /** Strongly connected components with more than one member (Tarjan). */
  function cycles(set: ReadonlySet<string>): string[][] {
    const index = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const onStack = new Set<string>();
    const found: string[][] = [];
    let next = 0;
    const visit = (id: string) => {
      index.set(id, next);
      low.set(id, next);
      next++;
      stack.push(id);
      onStack.add(id);
      const d = byId.get(id);
      for (const [depId] of d ? deps(d) : []) {
        if (!set.has(depId)) continue;
        if (!index.has(depId)) {
          visit(depId);
          low.set(id, Math.min(low.get(id) ?? 0, low.get(depId) ?? 0));
        } else if (onStack.has(depId)) {
          low.set(id, Math.min(low.get(id) ?? 0, index.get(depId) ?? 0));
        }
      }
      if (low.get(id) === index.get(id)) {
        const component: string[] = [];
        let member: string | undefined;
        do {
          member = stack.pop();
          if (member === undefined) break;
          onStack.delete(member);
          component.push(member);
        } while (member !== id);
        const selfLoop = component.length === 1 && byId.get(id)?.dependencies?.[id] !== undefined;
        if (component.length > 1 || selfLoop) found.push(component.reverse());
      }
    };
    for (const id of set) if (!index.has(id)) visit(id);
    return found;
  }

  // Report descriptor errors always, and other refusals only for modules someone wanted.
  const wanted = new Set<string>();
  const want = (id: string) => {
    if (wanted.has(id)) return;
    wanted.add(id);
    const d = byId.get(id);
    if (d) for (const [dep] of deps(d)) want(dep);
  };
  roots.forEach(want);
  for (const [id, { code, reason }] of refused) {
    const descriptorError = code === 'invalid-version' || code === 'invalid-range';
    if (descriptorError || wanted.has(id) || attempted.has(id)) {
      diagnostics.push(error(id, code, `Module "${id}" cannot be enabled: ${reason}.`));
    }
  }
  for (const id of enabled) {
    for (const token of byId.get(id)?.recommends ?? []) {
      if (providers(token, enabled).length === 0) {
        diagnostics.push({
          moduleId: id,
          severity: 'warning',
          code: 'missing-recommendation',
          message: `Module "${id}" recommends a provider of "${token}", but no enabled module provides it.`,
        });
      }
    }
  }

  return { enabled: sortTopologically(enabled), reasons, diagnostics };

  /** Dependencies first; providers before the modules requiring them where that adds no cycle. */
  function sortTopologically(set: ReadonlySet<string>): string[] {
    const sorted: string[] = [];
    const state = new Map<string, 'visiting' | 'done'>();
    const visit = (id: string) => {
      if (state.has(id)) return;
      state.set(id, 'visiting');
      const d = byId.get(id);
      for (const [depId] of d ? deps(d) : []) if (set.has(depId)) visit(depId);
      for (const token of d?.requires ?? []) {
        for (const p of providers(token, set)) if (!state.has(p)) visit(p);
      }
      state.set(id, 'done');
      sorted.push(id);
    };
    [...set].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)).forEach(visit);
    return sorted;
  }
}

function error(moduleId: string, code: ModuleDiagnosticCode, message: string): ModuleDiagnostic {
  return { moduleId, severity: 'error', code, message };
}
