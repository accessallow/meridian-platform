import { defineModule, msg } from '@meridian/core';
import { registerViews } from '@meridian/windows';
import { OUTPUT_VIEW_ID } from './io';

/** The `meridian.output` module: the Output window (Window › Output). */
export const outputModule = defineModule({
  id: 'meridian.output',
  displayName: 'Meridian Output',
  description: 'Output window: IO tabs, writers, hyperlinks.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
    'meridian.windows': '^0.1.0',
  },
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: registerViews({
    id: OUTPUT_VIEW_ID,
    component: () => import('./output-view').then((m) => m.OutputView),
    mode: 'output',
    displayName: msg('meridian.output.title'),
    icon: 'terminal',
    menuPosition: 220,
  }),
});
