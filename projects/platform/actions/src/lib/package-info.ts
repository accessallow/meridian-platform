import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';

/**
 * Identity of the `@meridian/actions` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const ACTIONS_PACKAGE = {
  name: '@meridian/actions',
  dependsOn: [CORE_PACKAGE.name, UI_PACKAGE.name],
} as const;
