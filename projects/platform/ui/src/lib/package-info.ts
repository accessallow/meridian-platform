import { CORE_PACKAGE } from '@meridian/core';

/**
 * Identity of the `@meridian/ui` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const UI_PACKAGE = {
  name: '@meridian/ui',
  dependsOn: [CORE_PACKAGE.name],
} as const;
