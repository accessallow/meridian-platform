import { defineModule } from '@meridian/core';

/**
 * The `meridian.progress` module: the status bar's progress indicator. `ProgressService` and
 * `TaskRunner` work without it; the module only shows the running tasks.
 */
export const progressModule = defineModule({
  id: 'meridian.progress',
  displayName: 'Meridian Progress',
  description: 'Progress handles and the TaskRunner.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: {
    'StatusBar/Right': [
      {
        id: 'meridian.progress',
        position: 9000,
        instance: () => import('./progress-indicator').then((m) => m.ProgressIndicator),
      },
    ],
  },
});
