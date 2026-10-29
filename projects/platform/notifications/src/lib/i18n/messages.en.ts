import { MessageBundle } from '@meridian/core';

/** English messages of `meridian.notifications`. */
export const messages: MessageBundle = {
  'meridian.notifications.title': 'Notifications',
  'meridian.notifications.show': '&Notifications',
  'meridian.notifications.bell':
    'Notifications{unread, plural, =0 {} one { (# unread)} other { (# unread)}}',
  'meridian.notifications.clearAll': 'Clear all',
  'meridian.notifications.none': 'No notifications.',
  'meridian.notifications.details': 'Details',
  'meridian.notifications.dismiss': 'Dismiss',
  'meridian.notifications.remove': 'Remove "{title}"',
  'meridian.notifications.unexpected': 'Unexpected exception',
};
