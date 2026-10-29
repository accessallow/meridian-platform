import { DestroyRef, inject } from '@angular/core';
import { defineAction, registerActions } from '@meridian/actions';
import { defineModule, LogRecord, LogService, mergeLayers, msg } from '@meridian/core';
import { NotificationOptions, NotificationService } from './notification-service';

/** The log source of uncaught errors; the shell's error handler logs them there. */
export const ERRORS_LOG_SOURCE = 'meridian.errors';

/** View › Notifications: opens the notification centre. */
export const showNotificationsAction = defineAction({
  id: 'meridian.notifications.show',
  category: 'View',
  displayName: msg('meridian.notifications.show'),
  icon: 'bell',
  references: [{ path: 'Menu/View', position: 400 }],
  perform: () => {
    inject(NotificationService).setCentreOpen(true);
  },
});

/** The notification for an uncaught error logged under {@link ERRORS_LOG_SOURCE}. */
export function errorNotification(record: LogRecord): NotificationOptions {
  const error = record.data[0];
  const detail =
    error instanceof Error ? error.message : typeof error === 'string' ? error : record.message;
  const details =
    error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : null;
  return {
    title: msg('meridian.notifications.unexpected'),
    detail,
    category: 'error',
    ...(details ? { details } : {}),
  };
}

/**
 * The `meridian.notifications` module: the status bar's bell with the notification centre and
 * balloons, View › Notifications, and "Unexpected exception" notifications for uncaught errors
 * (the NetBeans exception reporter).
 */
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
  messages: { en: () => import('./i18n/messages.en').then((m) => m.messages) },
  layer: mergeLayers(registerActions(showNotificationsAction), {
    'StatusBar/Right': [
      {
        id: 'meridian.notifications',
        position: 9100,
        instance: () => import('./notification-bell').then((m) => m.NotificationBell),
      },
    ],
  }),
  activate: () => {
    const notifications = inject(NotificationService);
    const remove = inject(LogService).addSink((record) => {
      if (record.source === ERRORS_LOG_SOURCE && record.level === 'error') {
        notifications.notify(errorNotification(record));
      }
    });
    inject(DestroyRef).onDestroy(remove);
  },
});
