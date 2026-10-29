import { defineModule } from '@meridian/core';

/** The `meridian.notifications` module. */
export const notificationsModule = defineModule({
  id: 'meridian.notifications',
  displayName: 'Meridian Notifications',
  description: 'Notification balloons and the notification centre.',
  version: '0.1.0',
  dependencies: {
    'meridian.core': '^0.1.0',
    'meridian.ui': '^0.1.0',
    'meridian.actions': '^0.1.0',
  },
});
