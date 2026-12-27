import type { KeyboardEvent, RefObject } from 'react';
import { Flag, X } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import {
  communityReportsCopy,
  type CommunityReport,
} from '@/data/demoCommunityReports';
import { ReportStatusBadge } from '@/features/community-reports/CommunityReportStatusBadge';

export interface CommunityReportDetailsProps {
  report: CommunityReport | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
}

/**
 * Inline Community Report detail panel from the Stitch reference (opened by "View Report").
 *
 * It keeps the four information lanes visibly separate (Observed Facts, Analytical
 * Observations (Synthetic), External Verified Intelligence, Unverified Community Claims) and
 * labels the "Report Abuse" action as a local-only demonstration. Escape closes the panel.
 */
export function CommunityReportDetails({
  report,
  headingRef,
  onClose,
}: CommunityReportDetailsProps) {
  const { toast } = useToast();
  const copy = communityReportsCopy.details;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && report) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  }

  function handleAbuse() {
    toast(copy.abuseToast);
  }

  return (
    <section
      id="cr-detail-panel"
      hidden={!report}
      aria-label={copy.ariaLabel}
      onKeyDown={handleKeyDown}
      className="overflow-hidden rounded-md border border-outline bg-surface"
    >
      {report ? (
        <>
          <div className="flex flex-col justify-between gap-3 border-b border-outline bg-surface-elevated px-6 py-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                id="detail-report-id"
                className="rounded-sm border border-outline bg-surface px-2.5 py-0.5 font-mono text-mono-sm font-medium text-on-surface"
              >
                {report.id}
              </span>
              <h2
                ref={headingRef}
                id="detail-report-title"
                tabIndex={-1}
                className="rounded-sm font-title text-title-md font-semibold text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {report.title}
              </h2>
              <span id="detail-report-status" className="inline-flex">
                <ReportStatusBadge status={report.status} />
              </span>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                id="flag-abuse-btn"
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={
                  <Flag className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" aria-hidden="true" />
                }
                onClick={handleAbuse}
                className="!px-3"
              >
                {copy.reportAbuseLabel}
              </Button>
              <Button
                id="close-cr-detail-btn"
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={
                  <X className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" aria-hidden="true" />
                }
                onClick={onClose}
                className="!px-3"
              >
                {copy.closeLabel}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-6 p-6">
            <div className="grid grid-cols-2 gap-4 border-b border-outline-subtle pb-5 font-body text-body-sm sm:grid-cols-4">
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.category}
                </span>
                <p id="detail-cr-category" className="mt-1 break-words font-medium text-on-surface">
                  {report.category}
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.type}
                </span>
                <p id="detail-cr-type" className="mt-1 break-words font-medium text-on-surface">
                  {report.submissionType}
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.date}
                </span>
                <p id="detail-cr-date" className="mt-1 tabular-nums text-on-surface">
                  {report.dateLabel}
                </p>
              </div>
              <div className="min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {copy.metadataLabels.similar}
                </span>
                <p id="detail-cr-similar" className="mt-1 break-words text-on-surface">
                  {report.similarCount}
                  {copy.similarSuffix}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-7">
                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.descriptionHeading}
                  </h3>
                  <p
                    id="detail-cr-desc"
                    className="mt-1 break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]"
                  >
                    {report.description}
                  </p>
                </div>
                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.evidenceHeading}
                  </h3>
                  <p
                    id="detail-cr-evidence"
                    className="mt-1 break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]"
                  >
                    {report.evidence}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 lg:col-span-5">
                <div>
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.indicatorsHeading}
                  </h3>
                  <ul
                    id="detail-cr-indicators"
                    className="mt-1.5 divide-y divide-outline-subtle overflow-hidden rounded border border-outline bg-surface-elevated"
                  >
                    {report.indicators.map((indicator) => (
                      <li
                        key={indicator}
                        className="break-words px-3 py-2 font-mono text-mono-sm text-on-surface [overflow-wrap:anywhere]"
                      >
                        {indicator}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-1 rounded border border-outline bg-surface-elevated p-4">
                  <h3 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.moderationHeading}
                  </h3>
                  <p
                    id="detail-cr-mod-notes"
                    className="font-body text-body-sm leading-relaxed text-on-surface-variant"
                  >
                    {report.moderationNotes}
                  </p>
                </div>
              </div>
            </div>

            {/* Four separate evidence lanes */}
            <div className="border-t border-outline-subtle pt-5">
              <h3 className="font-label text-label-md font-semibold text-on-surface">
                {copy.lanesHeading}
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="flex flex-col gap-1.5 rounded border border-outline bg-surface p-4">
                  <h4 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.laneLabels.observedFacts}
                  </h4>
                  <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
                    {report.lanes.observedFacts}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 rounded border border-outline bg-surface p-4">
                  <h4 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.laneLabels.analytical}
                  </h4>
                  <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
                    {report.lanes.analyticalObservations}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 rounded border border-outline bg-surface p-4">
                  <h4 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.laneLabels.external}
                  </h4>
                  <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
                    {report.lanes.externalIntelligence}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 rounded border border-dashed border-outline bg-surface-elevated p-4">
                  <h4 className="font-label text-label-md font-semibold text-on-surface">
                    {copy.laneLabels.community}
                  </h4>
                  <p className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
                    {report.lanes.communityClaim}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
