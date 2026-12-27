import { Database, Info } from 'lucide-react';
import { Breadcrumbs, ButtonLink } from '@/components/ui';
import { adminModerationCopy } from '@/data/demoAdminModeration';

export interface AdminModerationHeaderProps {
  totalCount: number;
  onOpenInfo: () => void;
}

/**
 * Admin Moderation header from the approved Stitch reference: breadcrumb, title with
 * Internal Review Queue and Demonstration Data chips, description, synthetic snapshot count,
 * and the Public Community Feed link to the existing Community Reports route.
 *
 * The Stitch "Last synced ... UTC" timestamp is intentionally replaced with a synthetic
 * fixture count because no sync, clock, or live data source exists.
 */
export function AdminModerationHeader({ totalCount, onOpenInfo }: AdminModerationHeaderProps) {
  const copy = adminModerationCopy;

  return (
    <header className="flex flex-col gap-4 border-b border-outline pb-6">
      <Breadcrumbs
        items={[
          { label: 'Overview', href: '/overview' },
          { label: copy.breadcrumbParent, href: '/community-reports' },
          { label: copy.breadcrumbCurrent },
        ]}
      />

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              id="admin-moderation-title"
              className="text-balance font-display text-display-sm tracking-tight text-on-surface"
            >
              {copy.title}
            </h1>
            <span className="rounded-sm border border-outline bg-surface-elevated px-2 py-0.5 font-label text-label-sm text-on-surface">
              {copy.queueChip}
            </span>
            <button
              id="moderation-demo-chip"
              type="button"
              aria-label={adminModerationCopy.info.openLabel}
              aria-haspopup="dialog"
              onClick={onOpenInfo}
              className="inline-flex min-h-11 items-center gap-1 rounded-sm border border-outline bg-surface px-2 font-label text-label-sm text-on-surface-variant transition-colors duration-state-change hover:bg-surface-elevated hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-h-0 lg:py-0.5"
            >
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {copy.demoChip}
            </button>
          </div>
          <p className="max-w-3xl text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <span
            id="moderation-snapshot"
            className="inline-flex items-center gap-1.5 font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {copy.snapshotLabel} · {totalCount} {copy.snapshotSuffix}
            </span>
          </span>
          <ButtonLink
            id="public-community-feed-link"
            to="/community-reports"
            variant="secondary"
            size="md"
            className="w-full whitespace-nowrap !px-3.5 max-lg:min-h-11 sm:w-auto"
          >
            {copy.publicFeedLabel}
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
