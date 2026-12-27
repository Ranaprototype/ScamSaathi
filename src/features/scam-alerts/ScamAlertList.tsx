import { BellOff } from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { scamAlertsCopy, type ScamAlertItem } from '@/data/demoScamAlerts';
import { AlertPriorityBadge, AlertStatusBadge } from '@/features/scam-alerts/ScamAlertBadges';

export interface ScamAlertListProps {
  alerts: ScamAlertItem[];
  selectedId: string | null;
  onView: (id: string) => void;
  onToggleRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onResetFilters: () => void;
}

/**
 * Scam Alerts feed from the approved Stitch design: a divided list of alert articles with
 * unread/read indicator, ID, priority/status/category/Demo badges, title, summary, provenance
 * meta line, and View Details / Mark Read / Dismiss actions. When filters match nothing, an
 * honest empty state with "Reset All Filters" is shown instead.
 */
export function ScamAlertList({
  alerts,
  selectedId,
  onView,
  onToggleRead,
  onDismiss,
  onResetFilters,
}: ScamAlertListProps) {
  const { feed, filters } = scamAlertsCopy;

  return (
    <section id="alerts-feed" aria-label={feed.ariaLabel} className="flex flex-col gap-4">
      {alerts.length === 0 ? (
        <div
          id="alerts-empty-state"
          className="flex flex-col items-center gap-3 rounded-md border border-outline bg-surface p-12 text-center"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-outline bg-surface-elevated text-on-surface-variant">
            <BellOff className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1">
            <h2 className="font-title text-title-md font-semibold text-on-surface">
              {filters.emptyHeading}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">{filters.emptyBody}</p>
          </div>
          <Button
            id="reset-filters-btn"
            type="button"
            variant="primary"
            size="md"
            onClick={onResetFilters}
            className="mt-1 !px-4"
          >
            {filters.resetFiltersLabel}
          </Button>
        </div>
      ) : (
        <div
          id="alerts-feed-list"
          className="divide-y divide-outline rounded-md border border-outline bg-surface"
        >
          {alerts.map((alert) => {
            const selected = alert.id === selectedId;
            return (
              <article
                key={alert.id}
                data-alert-id={alert.id}
                data-alert-priority={alert.priority}
                data-alert-status={alert.status}
                data-alert-category={alert.category}
                data-alert-unread={alert.unread ? 'true' : 'false'}
                className={cn(
                  'flex flex-col justify-between gap-4 p-5 transition-colors duration-state-change lg:flex-row lg:items-start',
                  alert.unread ? 'bg-surface-elevated/60' : 'bg-surface',
                  selected ? 'ring-1 ring-inset ring-primary' : '',
                  'hover:bg-surface-elevated',
                )}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        alert.unread ? 'bg-primary' : 'border border-outline',
                      )}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      {alert.id}
                    </span>
                    <AlertPriorityBadge priority={alert.priority} />
                    <AlertStatusBadge status={alert.status} />
                    <span className="rounded-sm border border-outline bg-surface px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                      {alert.category}
                    </span>
                    <span className="rounded-sm border border-outline bg-primary-container px-1.5 py-0.5 font-label text-label-sm text-on-surface-variant">
                      {feed.demoBadge}
                    </span>
                  </div>

                  <h2 className="font-title text-title-sm font-semibold text-on-surface">
                    {alert.title}
                  </h2>
                  <p className="max-w-3xl text-pretty font-body text-body-sm text-on-surface-variant">
                    {alert.shortDescription}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 font-body text-body-sm tabular-nums text-on-surface-variant">
                    <span>
                      {feed.sourcePrefix}
                      <strong className="font-medium text-on-surface">{alert.source}</strong> (
                      {alert.sourceStatus})
                    </span>
                    <span>
                      {feed.publishedPrefix}
                      {alert.publishedLabel}
                    </span>
                    <span>
                      {feed.updatedPrefix}
                      {alert.updatedLabel}
                    </span>
                    <span>{alert.unread ? feed.unreadLabel : feed.readLabel}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 lg:pt-1">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    data-action="details"
                    data-id={alert.id}
                    aria-expanded={selected}
                    aria-controls="alert-detail-panel"
                    aria-label={`${feed.viewAriaPrefix}${alert.id}`}
                    onClick={() => onView(alert.id)}
                    className="!px-3"
                  >
                    {selected ? feed.viewingLabel : feed.viewDetailsLabel}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-action="toggle-read"
                    data-id={alert.id}
                    aria-label={`${
                      alert.unread ? feed.markReadAriaPrefix : feed.markUnreadAriaPrefix
                    }${alert.id}`}
                    onClick={() => onToggleRead(alert.id)}
                    className="!px-2.5"
                  >
                    {alert.unread ? feed.markReadLabel : feed.markUnreadLabel}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-action="dismiss"
                    data-id={alert.id}
                    aria-label={`${feed.dismissAriaPrefix}${alert.id}`}
                    onClick={() => onDismiss(alert.id)}
                    className="!px-2.5 !text-on-surface-variant"
                  >
                    {feed.dismissLabel}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
