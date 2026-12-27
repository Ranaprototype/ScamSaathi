import type { NotificationRecord } from '@/data/demoNotifications';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';

export interface NotificationItemProps {
  record: NotificationRecord;
  onMarkRead: (id: string) => void;
}

/**
 * Individual notification row from the approved Stitch reference.
 *
 * Shows the notification title with masked artifact, category pill, read/unread badge,
 * description, timestamp, and a "Mark read" button for unread items.
 */
export function NotificationItem({ record, onMarkRead }: NotificationItemProps) {
  return (
    <li
      data-category={record.category}
      data-unread={record.read ? 'false' : 'true'}
      className="notification-row py-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md hover:bg-surface-elevated px-gutter-sm -mx-gutter-sm rounded transition-colors duration-state-change"
    >
      <div className="flex items-center gap-gutter-md min-w-0">
        <span
          className={cn(
            'unread-dot w-2 h-2 rounded-full shrink-0',
            record.read ? 'border border-outline' : 'bg-primary',
          )}
          aria-label={record.read ? 'Read' : 'Unread'}
        />
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center flex-wrap gap-gutter-sm">
            <span className={cn('font-title text-title-sm', record.read ? 'text-on-surface-variant' : 'text-on-surface')}>
              {record.title}
            </span>
            <span
              className="inline-flex items-center px-gutter-sm py-0.5 bg-surface-elevated text-on-surface border border-outline rounded-sm font-label text-label-sm"
            >
              {record.category}
            </span>
            <span
              className={cn(
                'status-badge inline-flex items-center px-gutter-sm py-0.5 rounded-sm font-label text-label-sm',
                record.read
                  ? 'bg-surface-elevated text-on-surface-variant border border-outline'
                  : 'bg-primary/10 text-primary border border-primary/20',
              )}
            >
              {record.read ? 'Read' : 'Unread'}
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {record.description}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-gutter-md shrink-0 pl-gutter-lg sm:pl-0">
        <span className="font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
          {record.dateLabel}
        </span>
        {!record.read && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mark-one-btn font-label text-label-md text-on-surface underline decoration-outline hover:decoration-primary whitespace-nowrap"
            onClick={() => onMarkRead(record.id)}
          >
            Mark read
          </Button>
        )}
      </div>
    </li>
  );
}
