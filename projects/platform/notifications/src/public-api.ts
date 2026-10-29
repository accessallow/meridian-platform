/*
 * Public API surface of @meridian/notifications.
 */

export {
  ERRORS_LOG_SOURCE,
  errorNotification,
  notificationsModule,
  showNotificationsAction,
} from './lib/notifications-module';
export {
  MAX_NOTIFICATIONS,
  Notification,
  NotificationService,
  type NotificationAction,
  type NotificationCategory,
  type NotificationOptions,
  type NotificationPriority,
} from './lib/notification-service';
