import { notificationsCopy } from '@/data/demoNotifications';

const { empty } = notificationsCopy;

/**
 * Empty state shown when filters match no notifications.
 */
export function NotificationEmptyState() {
  return (
    <div id="empty-notifications-state" className="py-12 text-center border-t border-b border-outline">
      <p className="font-body text-body-md text-on-surface-variant">{empty.heading}</p>
      <p className="max-w-md font-body text-body-sm text-on-surface-variant">{empty.body}</p>
    </div>
  );
}
