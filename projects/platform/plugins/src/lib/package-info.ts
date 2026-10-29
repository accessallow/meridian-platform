import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';
import { ACTIONS_PACKAGE } from '@meridian/actions';
import { WINDOWS_PACKAGE } from '@meridian/windows';
import { DIALOGS_PACKAGE } from '@meridian/dialogs';

/**
 * Identity of the `@meridian/plugins` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const PLUGINS_PACKAGE = {
  name: '@meridian/plugins',
  dependsOn: [
    CORE_PACKAGE.name,
    UI_PACKAGE.name,
    ACTIONS_PACKAGE.name,
    WINDOWS_PACKAGE.name,
    DIALOGS_PACKAGE.name,
  ],
} as const;
