import { Clock, Plus } from 'lucide-react';
import { Breadcrumbs, Button } from '@/components/ui';
import { communityReportsCopy } from '@/data/demoCommunityReports';

export interface CommunityReportsHeaderProps {
  totalCount: number;
  onSubmitReport: () => void;
}

/**
 * Community Reports header from the approved Stitch reference: breadcrumb, title with
 * Demonstration Data chip, description, submission count (Demo), snapshot time and the
 * "Submit a Report" action that opens the local-only submission modal.
 */
export function CommunityReportsHeader({ totalCount, onSubmitReport }: CommunityReportsHeaderProps) {
  const copy = communityReportsCopy;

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
              id="community-demo-chip"
              className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <span
            id="header-total-count-wrap"
            className="font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            <strong id="header-total-count" className="font-medium text-on-surface">
              {totalCount}
            </strong>
            {copy.header.submissionsSuffix}
          </span>
          <span className="text-outline" aria-hidden="true">
            |
          </span>
          <span
            id="community-snapshot"
            className="inline-flex items-center gap-1.5 font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {copy.header.snapshotPrefix}
              {copy.header.snapshotTime}
            </span>
          </span>
          <Button
            id="open-submit-modal-btn"
            type="button"
            variant="primary"
            size="md"
            leftIcon={<Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}
            onClick={onSubmitReport}
            className="!px-3.5"
          >
            {copy.header.submitLabel}
          </Button>
        </div>
      </div>
    </header>
  );
}
