import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion, LayoutDashboard } from 'lucide-react';
import { EmptyState, buttonClassName } from '@/components/ui';
import {
  communityReportDetailCopy,
  formatRequestedReportId,
} from '@/data/demoCommunityReportDetail';

export interface CommunityReportMissingStateProps {
  requestedId?: string | null;
}

/**
 * Graceful empty state for unknown or missing community report IDs. It never fabricates a
 * record; it displays the safely redacted requested ID and returns to the existing list.
 */
export function CommunityReportMissingState({ requestedId }: CommunityReportMissingStateProps) {
  const copy = communityReportDetailCopy.missing;
  const displayId = formatRequestedReportId(requestedId);

  return (
    <section id="report-missing-state" aria-label={copy.ariaLabel}>
      <EmptyState
        icon={FileQuestion}
        title={copy.heading}
        description={
          <>
            <span className="block">{copy.body}</span>
            <span
              id="missing-requested-id"
              className="mt-2 block break-all font-mono text-mono-sm text-on-surface-variant"
            >
              {copy.requestedIdPrefix}
              {displayId}
            </span>
          </>
        }
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              id="missing-back-btn"
              to="/community-reports"
              className={buttonClassName({
                variant: 'primary',
                size: 'md',
                className: 'min-h-11 !px-gutter-md',
              })}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.backLabel}</span>
            </Link>
            <Link
              id="missing-overview-btn"
              to="/overview"
              className={buttonClassName({
                variant: 'secondary',
                size: 'md',
                className: 'min-h-11 !px-gutter-md',
              })}
            >
              <LayoutDashboard
                className="h-4 w-4 shrink-0 text-on-surface-variant"
                aria-hidden="true"
              />
              <span>{copy.overviewLabel}</span>
            </Link>
          </div>
        }
      />
    </section>
  );
}
