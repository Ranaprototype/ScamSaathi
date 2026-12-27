import { CheckCheck, Clock, SlidersHorizontal } from 'lucide-react';
import { Breadcrumbs, Button } from '@/components/ui';
import { scamAlertsCopy } from '@/data/demoScamAlerts';

export interface ScamAlertsHeaderProps {
  onOpenPreferences: () => void;
  onMarkAllRead: () => void;
}

/**
 * Scam Alerts header from the approved Stitch reference: Overview / Scam Alerts breadcrumb,
 * title with Demonstration Data chip, description, demo snapshot time, Alert Preferences and
 * Mark All as Read actions. Read state and preferences are local to this preview only.
 */
export function ScamAlertsHeader({ onOpenPreferences, onMarkAllRead }: ScamAlertsHeaderProps) {
  const copy = scamAlertsCopy;

  return (
    <header className="flex flex-col gap-4 border-b border-outline pb-6">
      <Breadcrumbs items={[{ label: 'Overview', href: '/overview' }, { label: copy.title }]} />

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-balance font-display text-display-sm text-on-surface">
              {copy.title}
            </h1>
            <span
              id="alerts-demo-chip"
              className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="max-w-2xl text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <span
            id="alerts-snapshot"
            className="mr-1 inline-flex items-center gap-1.5 font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {copy.header.snapshotPrefix}
              {copy.header.snapshotTime}
            </span>
          </span>

          <Button
            id="open-preferences-btn"
            type="button"
            variant="secondary"
            size="md"
            leftIcon={
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            }
            onClick={onOpenPreferences}
            className="!px-3.5"
          >
            {copy.header.preferencesLabel}
          </Button>

          <Button
            id="mark-all-read-btn"
            type="button"
            variant="primary"
            size="md"
            leftIcon={<CheckCheck className="h-4 w-4 shrink-0" aria-hidden="true" />}
            onClick={onMarkAllRead}
            className="!px-3.5"
          >
            {copy.header.markAllReadLabel}
          </Button>
        </div>
      </div>
    </header>
  );
}
