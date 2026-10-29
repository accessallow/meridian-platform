import { MessageBundle } from '@meridian/core';

/** English messages of `meridian.progress`. */
export const messages: MessageBundle = {
  'meridian.progress.tasks': 'Running tasks',
  'meridian.progress.summary':
    '{name}{others, plural, =0 {} one { and # more task} other { and # more tasks}}',
  'meridian.progress.cancel': 'Cancel {name}',
};
