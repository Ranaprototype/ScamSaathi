import { ArrowLeft, ShieldPlus } from 'lucide-react';
import { Breadcrumbs, ButtonLink } from '@/components/ui';
import type { ReportStatus } from '@/data/demoCommunityReports';
import { communityReportDetailCopy } from '@/data/demoCommunityReportDetail';
import { ReportStatusBadge } from '@/features/community-reports/CommunityReportStatusBadge';

export interface CommunityReportDetailHeaderProps {
  /** The matched fixture ID, or null for the missing-record state. */
  reportId: string | null;
  status?: ReportStatus | null;
}

/**
 * Detail page header from the approved Stitch reference: Community Reports / Report Detail
 * breadcrumb, title row with Report ID + status + Demonstration Data chips, description, and
 * Back / Investigate actions. Mobile reverses the two actions so the primary action sits on top.
 */
export function CommunityReportDetailHeader({
  reportId,
  status = null,
}: CommunityReportDetailHeaderProps) {
  const copy = communityReportDetailCopy;

  return (
    <header className="flex flex-col gap-4 border-b border-outline pb-6">
      <Breadcrumbs
        items={[
          { label: copy.breadcrumbParent, href: '/community-reports' },
          { label: copy.breadcrumbCurrent },
        ]}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
            <h1
              id="community-report-detail-title"
              tabIndex={-1}
              className="font-display text-display-sm tracking-tight text-on-surface focus-visible:outline-none"
            >
              {copy.title}
            </h1>
            {reportId ? (
              <>
                <span
                  id="detail-report-id-chip"
                  className="w-fit rounded-sm border border-outline bg-surface-elevated px-2.5 py-0.5 font-mono text-mono-sm font-medium text-on-surface"
                >
                  {reportId}
                </span>
                {status ? (
                  <span id="detail-status-chip" className="inline-flex w-fit">
                    <ReportStatusBadge status={status} />
                  </span>
                ) : null}
              </>
            ) : null}
            <span
              id="detail-demo-chip"
              className="inline-flex w-fit items-center rounded-sm border border-outline bg-surface px-2.5 py-0.5 font-label text-label-sm text-on-surface-variant"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="max-w-3xl font-body text-body-md text-on-surface-variant">
            {copy.pageDescription}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5 lg:shrink-0">
          <ButtonLink
            id="back-to-reports-btn"
            to="/community-reports"
            variant="secondary"
            size="md"
            leftIcon={
              <ArrowLeft className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
            }
            className="min-h-11 w-full !px-3.5 sm:w-auto"
          >
            {copy.backLabel}
          </ButtonLink>
          {reportId ? (
            <ButtonLink
              id="investigate-indicators-btn"
              to="/investigations/new"
              variant="primary"
              size="md"
              leftIcon={<ShieldPlus className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="min-h-11 w-full !px-3.5 sm:w-auto"
            >
              {copy.investigateLabel}
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </header>
  );
}
