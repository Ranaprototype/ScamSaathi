import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  communityReports,
  communityReportsCopy,
  computeCommunityReportStats,
  filterCommunityReports,
  getCommunityReport,
  parseReportSort,
  readCommunityReportFilters,
  sortCommunityReports,
  type CommunityReportFilters,
  type ReportSortDirection,
} from '@/data/demoCommunityReports';
import { CommunityReportDetails } from '@/features/community-reports/CommunityReportDetails';
import { CommunityReportFilters as CommunityReportFiltersPanel } from '@/features/community-reports/CommunityReportFilters';
import { CommunityReportList } from '@/features/community-reports/CommunityReportList';
import { CommunityReportOverview } from '@/features/community-reports/CommunityReportOverview';
import { CommunityReportPatterns } from '@/features/community-reports/CommunityReportPatterns';
import { CommunityReportSubmission } from '@/features/community-reports/CommunityReportSubmission';
import { CommunityReportsHeader } from '@/features/community-reports/CommunityReportsHeader';
import { CommunityTrustNotice } from '@/features/community-reports/CommunityTrustNotice';

/**
 * Community Reports screen (Phase 10), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * Community reports are unverified user-submitted claims, never confirmed threat intelligence.
 * Every record, moderation status, pattern cluster, and count on this screen is a labelled
 * synthetic demonstration fixture. Filters, sort, the inline detail panel, and the local-only
 * submission draft are mirrored into the URL query so deep links and Back/Forward restore the
 * view. No network requests, persistence, moderation, or verification occur.
 */
export default function CommunityReportsPage() {
  usePageTitle(communityReportsCopy.title);

  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readCommunityReportFilters(searchParams);
  const sort = parseReportSort(searchParams.get('sort'));
  const selectedReport = getCommunityReport(searchParams.get('report'));
  const [submitOpen, setSubmitOpen] = useState(false);

  const stats = useMemo(() => computeCommunityReportStats(communityReports), []);
  const filtered = filterCommunityReports(communityReports, filters);
  const visibleReports = sortCommunityReports(filtered, sort);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);
  const returnFocusIdRef = useRef<string | null>(null);

  function applyParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  }

  function handleFilterChange(patch: Partial<CommunityReportFilters>) {
    const nextPatch: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (key === 'q') nextPatch.q = value === '' ? null : value;
      else nextPatch[key] = value === 'all' ? null : value;
    }
    applyParams(nextPatch);
  }

  function clearFilters() {
    applyParams({
      q: null,
      category: null,
      type: null,
      status: null,
      date: null,
      language: null,
      region: null,
    });
  }

  function handleSortChange(direction: ReportSortDirection) {
    applyParams({ sort: direction === 'oldest' ? 'oldest' : null });
  }

  function handleToggleDateSort() {
    applyParams({ sort: sort === 'oldest' ? null : 'oldest' });
  }

  function handleViewReport(id: string) {
    pendingFocusIdRef.current = id;
    applyParams({ report: id });
  }

  function handleCloseDetails() {
    if (selectedReport) returnFocusIdRef.current = selectedReport.id;
    applyParams({ report: null });
  }

  function handleViewCluster(category: string) {
    applyParams({
      category,
      q: null,
      type: null,
      status: null,
      date: null,
      language: null,
      region: null,
    });
    window.setTimeout(() => {
      document.getElementById('cr-records')?.scrollIntoView({ block: 'start' });
    }, 0);
  }

  // Focus moves to the detail heading when the panel opens, and returns to the visible
  // "View Report" trigger (or the filter panel) when the panel closes.
  useEffect(() => {
    if (selectedReport && pendingFocusIdRef.current === selectedReport.id) {
      pendingFocusIdRef.current = null;
      headingRef.current?.focus();
    }
    if (!selectedReport && returnFocusIdRef.current) {
      const id = returnFocusIdRef.current;
      returnFocusIdRef.current = null;
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>(`[data-view-report="${id}"]`),
      );
      const visibleButton = buttons.find((button) => button.getClientRects().length > 0);
      if (visibleButton) visibleButton.focus();
      else document.getElementById('report-search')?.focus();
    }
  }, [selectedReport]);

  const { demoNotice } = communityReportsCopy;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 pb-12">
      <CommunityReportsHeader
        totalCount={communityReports.length}
        onSubmitReport={() => setSubmitOpen(true)}
      />

      <div
        id="community-demo-notice"
        role="note"
        className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          <span className="font-medium text-on-surface">{demoNotice.lead}</span>{' '}
          {demoNotice.body}
        </p>
      </div>

      <CommunityReportOverview stats={stats} />

      <CommunityReportFiltersPanel
        filters={filters}
        sort={sort}
        resultCount={visibleReports.length}
        totalCount={communityReports.length}
        onChange={handleFilterChange}
        onSortChange={handleSortChange}
        onClear={clearFilters}
      />

      <CommunityReportList
        reports={visibleReports}
        selectedId={selectedReport?.id ?? null}
        sort={sort}
        onToggleDateSort={handleToggleDateSort}
        onView={handleViewReport}
        onResetFilters={clearFilters}
      />

      <CommunityReportDetails
        report={selectedReport}
        headingRef={headingRef}
        onClose={handleCloseDetails}
      />

      <CommunityReportPatterns onViewCluster={handleViewCluster} />

      <CommunityTrustNotice />

      <CommunityReportSubmission open={submitOpen} onClose={() => setSubmitOpen(false)} />
    </div>
  );
}
