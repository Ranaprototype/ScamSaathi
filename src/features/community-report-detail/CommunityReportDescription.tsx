import type { CommunityReport } from '@/data/demoCommunityReports';
import {
  communityReportDetailCopy,
  getMaskedContact,
  getReporterHandle,
  type ReportIndicatorRow,
} from '@/data/demoCommunityReportDetail';
import { redactPii } from '@/lib/redaction';

export interface CommunityReportDescriptionProps {
  report: CommunityReport;
  rows: ReportIndicatorRow[];
}

/**
 * "Report Description & Redacted Submission" card from Stitch. The description and excerpt
 * are passed through redaction before render, and the reporter handle / masked contact are
 * derived from the synthetic fixture ID and masked indicator values only.
 */
export function CommunityReportDescription({ report, rows }: CommunityReportDescriptionProps) {
  const copy = communityReportDetailCopy.description;
  const maskedDescription = redactPii(report.description);
  const maskedExcerpt = redactPii(report.evidence);
  const reporterHandle = getReporterHandle(report);
  const maskedContact = getMaskedContact(rows);

  return (
    <div
      id="report-description-card"
      className="flex flex-col rounded-md border border-outline bg-surface lg:col-span-7"
    >
      <div className="flex items-center justify-between gap-2 rounded-t-md border-b border-outline bg-surface-elevated px-4 py-3 sm:px-5 sm:py-3.5">
        <h2 className="min-w-0 font-title text-title-sm font-semibold text-on-surface">
          <span className="sm:hidden">{copy.headingShort}</span>
          <span className="hidden sm:inline">{copy.heading}</span>
        </h2>
        <span
          id="detail-description-eyebrow"
          className="shrink-0 font-label text-label-sm text-on-surface-variant"
        >
          {copy.eyebrow}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <p
          id="detail-description"
          className="break-words font-body text-body-md leading-relaxed text-on-surface [overflow-wrap:anywhere]"
        >
          {maskedDescription}
        </p>

        <blockquote
          id="detail-redacted-excerpt"
          className="break-words rounded border border-outline bg-surface-elevated p-3.5 font-mono text-mono-sm leading-relaxed text-on-surface [overflow-wrap:anywhere] sm:p-4"
        >
          <span aria-hidden="true">&ldquo;</span>
          {maskedExcerpt}
          <span aria-hidden="true">&rdquo;</span>
        </blockquote>

        <dl className="grid grid-cols-1 gap-3 border-t border-outline-subtle pt-3 sm:grid-cols-3 sm:gap-4 sm:pt-4">
          <div className="min-w-0">
            <dt className="font-label text-label-sm text-on-surface-variant">
              {copy.handleLabel}
            </dt>
            <dd
              id="detail-reporter-handle"
              className="mt-0.5 break-all font-mono text-mono-sm text-on-surface"
            >
              {reporterHandle}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="font-label text-label-sm text-on-surface-variant">
              {copy.contactLabel}
            </dt>
            <dd
              id="detail-masked-contact"
              className="mt-0.5 break-all font-mono text-mono-sm text-on-surface"
            >
              {maskedContact}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="font-label text-label-sm text-on-surface-variant">
              {copy.regionLabel}
            </dt>
            <dd
              id="detail-region-channel"
              className="mt-0.5 break-words font-body text-body-sm text-on-surface"
            >
              {report.region} · {report.submissionType}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
