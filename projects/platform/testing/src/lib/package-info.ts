import { CORE_PACKAGE } from '@meridian/core';

/**
 * Identity of the `@meridian/testing` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const TESTING_PACKAGE = {
  name: '@meridian/testing',
  dependsOn: [CORE_PACKAGE.name],
} as const;
