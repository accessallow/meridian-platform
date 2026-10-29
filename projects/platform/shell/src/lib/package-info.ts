import { CORE_PACKAGE } from '@meridian/core';
import { UI_PACKAGE } from '@meridian/ui';
import { ACTIONS_PACKAGE } from '@meridian/actions';
import { WINDOWS_PACKAGE } from '@meridian/windows';
import { DIALOGS_PACKAGE } from '@meridian/dialogs';
import { PROGRESS_PACKAGE } from '@meridian/progress';
import { NOTIFICATIONS_PACKAGE } from '@meridian/notifications';

/**
 * Identity of the `@meridian/shell` package and the platform packages it builds on.
 *
 * Scaffolding placeholder: superseded by the package's module descriptor once it is implemented.
 */
export const SHELL_PACKAGE = {
  name: '@meridian/shell',
  dependsOn: [
    CORE_PACKAGE.name,
    UI_PACKAGE.name,
    ACTIONS_PACKAGE.name,
    WINDOWS_PACKAGE.name,
    DIALOGS_PACKAGE.name,
    PROGRESS_PACKAGE.name,
    NOTIFICATIONS_PACKAGE.name,
  ],
} as const;
