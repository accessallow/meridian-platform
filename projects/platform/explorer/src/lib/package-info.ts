import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';
import { ACTIONS_PACKAGE } from '@meridian/actions';
import { NODES_PACKAGE } from '@meridian/nodes';
import { WINDOWS_PACKAGE } from '@meridian/windows';

/**
 * Identity of the `@meridian/explorer` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const EXPLORER_PACKAGE = {
  name: '@meridian/explorer',
  dependsOn: [
    CORE_PACKAGE.name,
    UI_PACKAGE.name,
    ACTIONS_PACKAGE.name,
    NODES_PACKAGE.name,
    WINDOWS_PACKAGE.name,
  ],
} as const;
