/**
 * Community Report Detail page (Phase 16), built against the approved Stitch desktop, tablet,
 * and mobile references.
 *
 * Displays one typed synthetic record from `demoCommunityReports.ts` with re-redacted
 * descriptions and indicators, separate evidence lanes, honest demo moderation info, and
 * links to other existing fixture records. Unknown IDs open a graceful not-found state.
 * No network requests, submissions, moderation actions, or external verification occur.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { getCommunityReport, type CommunityReport } from '@/data/demoCommunityReports';
import {
  buildReportIndicatorRows,
  buildReportTimeline,
  communityReportDetailCopy,
  getCommunityReportCluster,
  getRelatedCommunityReports,
} from '@/data/demoCommunityReportDetail';
import { CommunityReportDescription } from '@/features/community-report-detail/CommunityReportDescription';
import { CommunityReportDetailHeader } from '@/features/community-report-detail/CommunityReportDetailHeader';
import { CommunityReportEvidenceSummary } from '@/features/community-report-detail/CommunityReportEvidenceSummary';
import { CommunityReportIndicators } from '@/features/community-report-detail/CommunityReportIndicators';
import { CommunityReportMissingState } from '@/features/community-report-detail/CommunityReportMissingState';
import { CommunityReportRelated } from '@/features/community-report-detail/CommunityReportRelated';
import { CommunityReportSummary } from '@/features/community-report-detail/CommunityReportSummary';
import { CommunityReportTimeline } from '@/features/community-report-detail/CommunityReportTimeline';
import { CommunityReportTrustBand } from '@/features/community-report-detail/CommunityReportTrustBand';

export default function CommunityReportDetailPage() {
  usePageTitle(communityReportDetailCopy.pageTitle);

  const { id } = useParams<{ id: string }>();
  const report = getCommunityReport(id);
  const previousIdRef = useRef<string | undefined>(undefined);

  // On in-app navigation between reports (e.g. a related report link), start at the top and
  // move focus to the page heading so screen-reader and keyboard users land on the new record.
  // The initial mount is left untouched so browser scroll restoration is not disturbed.
  useEffect(() => {
    if (previousIdRef.current !== undefined && previousIdRef.current !== id) {
      window.scrollTo(0, 0);
      document.getElementById('community-report-detail-title')?.focus({ preventScroll: true });
    }
    previousIdRef.current = id;
  }, [id]);

  if (!report) {
    return (
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 pb-12 sm:gap-8">
        <CommunityReportDetailHeader reportId={null} />
        <CommunityReportMissingState requestedId={id} />
      </div>
    );
  }

  // Keyed by report ID so local UI state resets when navigating between related reports.
  return <CommunityReportDetailContent key={report.id} report={report} />;
}

function CommunityReportDetailContent({ report }: { report: CommunityReport }) {
  const cluster = getCommunityReportCluster(report);
  const rows = useMemo(() => buildReportIndicatorRows(report), [report]);
  const timeline = useMemo(() => buildReportTimeline(report, cluster), [report, cluster]);
  const related = useMemo(() => getRelatedCommunityReports(report), [report]);

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 pb-12 sm:gap-8">
      <CommunityReportDetailHeader reportId={report.id} status={report.status} />

      <CommunityReportTrustBand report={report} cluster={cluster} />

      <CommunityReportSummary report={report} />

      <section
        aria-label="Report description and evidence summary"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <CommunityReportDescription report={report} rows={rows} />
        <CommunityReportEvidenceSummary report={report} rows={rows} />
      </section>

      <CommunityReportIndicators rows={rows} />

      <section
        aria-label="Report timeline and related reports"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <CommunityReportTimeline entries={timeline} />
        <CommunityReportRelated items={related} />
      </section>
    </div>
  );
}
