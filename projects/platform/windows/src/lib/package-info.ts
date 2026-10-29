import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';
import { ACTIONS_PACKAGE } from '@meridian/actions';

/**
 * Identity of the `@meridian/windows` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const WINDOWS_PACKAGE = {
  name: '@meridian/windows',
  dependsOn: [CORE_PACKAGE.name, UI_PACKAGE.name, ACTIONS_PACKAGE.name],
} as const;
