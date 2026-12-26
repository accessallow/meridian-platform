import { ModuleDescriptor } from '@meridian/core';

/** The parts of a `package.json` the check reads. */
export interface PackageManifest {
  readonly name: string;
  readonly version: string;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
}

/** npm scopes of workspace packages that are Meridian modules. */
export const MODULE_SCOPES: readonly string[] = ['@meridian/', '@crm/', '@mc/'];

/**
 * The module id of a workspace package: `@meridian/core` is `meridian.core`, and hyphens become
 * dots, so `@crm/data-memory` is `crm.data.memory`.
 */
export function moduleIdOf(packageName: string): string {
  return packageName.replace(/^@/, '').replace('/', '.').replaceAll('-', '.');
}

/**
 * Lists every difference between a module descriptor and its package's `package.json`.
 *
 * The boundary check reads `package.json` to decide which imports are allowed, and the module
 * system reads the descriptor at runtime, so the two must agree: the id must match the package
 * name, the versions must match, and the workspace dependencies must equal the descriptor's
 * `dependencies`, range for range.
 */
export function descriptorMismatches(
  descriptor: ModuleDescriptor,
  manifest: PackageManifest,
): string[] {
  const problems: string[] = [];
  const expectedId = moduleIdOf(manifest.name);
  if (descriptor.id !== expectedId) {
    problems.push(`id is "${descriptor.id}" but package ${manifest.name} implies "${expectedId}"`);
  }
  if (descriptor.version !== manifest.version) {
    problems.push(`version is ${descriptor.version} but package.json has ${manifest.version}`);
  }
  const fromManifest = new Map<string, string>();
  for (const [name, range] of Object.entries({
    ...manifest.dependencies,
    ...manifest.peerDependencies,
  })) {
    if (MODULE_SCOPES.some((scope) => name.startsWith(scope)))
      fromManifest.set(moduleIdOf(name), range);
  }
  const fromDescriptor = new Map(Object.entries(descriptor.dependencies ?? {}));
  for (const [id, range] of fromManifest) {
    const declared = fromDescriptor.get(id);
    if (declared === undefined)
      problems.push(`package.json depends on "${id}" ${range}, the descriptor does not`);
    else if (declared !== range)
      problems.push(`"${id}" is ${declared} in the descriptor but ${range} in package.json`);
  }
  for (const [id, range] of fromDescriptor) {
    if (!fromManifest.has(id))
      problems.push(`the descriptor depends on "${id}" ${range}, package.json does not`);
  }
  return problems;
}

/** Throws if {@link descriptorMismatches} finds anything. */
export function expectDescriptorMatchesPackage(
  descriptor: ModuleDescriptor,
  manifest: PackageManifest,
): void {
  const problems = descriptorMismatches(descriptor, manifest);
  if (problems.length > 0) {
    throw new Error(
      `Module "${descriptor.id}" does not match ${manifest.name}/package.json:\n- ${problems.join('\n- ')}`,
    );
  }
}
