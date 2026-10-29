import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';

/**
 * Identity of the `@meridian/progress` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const PROGRESS_PACKAGE = {
  name: '@meridian/progress',
  dependsOn: [CORE_PACKAGE.name, UI_PACKAGE.name],
} as const;
