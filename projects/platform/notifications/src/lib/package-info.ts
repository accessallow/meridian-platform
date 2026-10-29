import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';
import { ACTIONS_PACKAGE } from '@meridian/actions';

/**
 * Identity of the `@meridian/notifications` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const NOTIFICATIONS_PACKAGE = {
  name: '@meridian/notifications',
  dependsOn: [CORE_PACKAGE.name, UI_PACKAGE.name, ACTIONS_PACKAGE.name],
} as const;
