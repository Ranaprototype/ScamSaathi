import type { NotificationRecord } from '@/data/demoNotifications';
import { NotificationItem } from '@/features/notifications/NotificationItem';

export interface NotificationListProps {
  records: NotificationRecord[];
  onMarkRead: (id: string) => void;
}

/**
 * Notification list from the approved Stitch reference.
 * Rows render as individual NotificationItem components.
 */
export function NotificationList({ records, onMarkRead }: NotificationListProps) {
  return (
    <ul id="notifications-list" className="divide-y divide-outline-subtle border-t border-b border-outline">
      {records.map((record) => (
        <NotificationItem key={record.id} record={record} onMarkRead={onMarkRead} />
      ))}
    </ul>
  );
}
