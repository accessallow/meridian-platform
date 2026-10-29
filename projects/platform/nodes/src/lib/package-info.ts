import { CORE_PACKAGE } from '@meridian/core';
import { ACTIONS_PACKAGE } from '@meridian/actions';

/**
 * Identity of the `@meridian/nodes` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const NODES_PACKAGE = {
  name: '@meridian/nodes',
  dependsOn: [CORE_PACKAGE.name, ACTIONS_PACKAGE.name],
} as const;
