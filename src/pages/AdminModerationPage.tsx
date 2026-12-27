/**
 * Admin Moderation page (Phase 17), built against the approved Stitch desktop, tablet, and
 * mobile references.
 *
 * Every row, summary count, evidence summary, and indicator comes from the existing synthetic
 * fixture dataset in `demoCommunityReports.ts` (re-redacted before render). Moderation statuses
 * are fixture labels viewed through the Stitch queue vocabulary; evidence statuses are
 * demo-derived from fixture fields. Decisions and notes only update local React state in this
 * browser tab: nothing is submitted, saved, published, persisted, or logged, and no real
 * moderator identity, timestamp, or verification exists.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { ConfirmDialog, useToast } from '@/components/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import { communityReports, getCommunityReport } from '@/data/demoCommunityReports';
import { formatRequestedReportId } from '@/data/demoCommunityReportDetail';
import {
  adminModerationCopy,
  computeModerationStats,
  filterModerationQueue,
  moderationDecisionResultLabels,
  readModerationQueueFilters,
  type LocalDemoAction,
  type ModerationDecision,
  type ModerationQueueFilters,
} from '@/data/demoAdminModeration';
import { AdminModerationFilters } from '@/features/admin-moderation/AdminModerationFilters';
import { AdminModerationHeader } from '@/features/admin-moderation/AdminModerationHeader';
import { AdminModerationInfoDialog } from '@/features/admin-moderation/AdminModerationInfoDialog';
import { AdminModerationNotice } from '@/features/admin-moderation/AdminModerationNotice';
import { AdminModerationQueue } from '@/features/admin-moderation/AdminModerationQueue';
import { AdminModerationReviewPanel } from '@/features/admin-moderation/AdminModerationReviewPanel';
import { AdminModerationSummary } from '@/features/admin-moderation/AdminModerationSummary';

export default function AdminModerationPage() {
  usePageTitle(adminModerationCopy.pageTitle);
  const { toast } = useToast();

  const [searchParams, setSearchParams] = useSearchParams();
  const filters = readModerationQueueFilters(searchParams);
  const requestedReportParam = searchParams.get('report');
  const requestedReport = getCommunityReport(requestedReportParam);

  const stats = useMemo(() => computeModerationStats(communityReports), []);

  const filtered = useMemo(
    () => filterModerationQueue(communityReports, filters),
    [filters.q, filters.category, filters.evidence, filters.status],
  );

  const fallbackReport = filtered[0] ?? communityReports[0];
  const selectedReport = requestedReport ?? fallbackReport;
  const invalidRequestedId =
    requestedReportParam && !requestedReport
      ? formatRequestedReportId(requestedReportParam)
      : null;

  // Browser-local demo moderation state only. Never persisted or sent anywhere.
  const [localActions, setLocalActions] = useState<Record<string, LocalDemoAction>>({});
  const [localNotes, setLocalNotes] = useState<Record<string, string[]>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [inspectedById, setInspectedById] = useState<Record<string, boolean>>({});
  const [blockedReportId, setBlockedReportId] = useState<string | null>(null);
  const [noteError, setNoteError] = useState('');
  const [noteStatus, setNoteStatus] = useState('');
  const [pending, setPending] = useState<{
    reportId: string;
    reportLabel: string;
    decision: ModerationDecision;
  } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

  const selectedId = selectedReport.id;
  const inspected = Boolean(inspectedById[selectedId]);
  const blockedMessage =
    blockedReportId === selectedId ? adminModerationCopy.review.inspectedBlocked : '';
  const localAction = localActions[selectedId];
  const reportLocalNotes = localNotes[selectedId] ?? [];

  useEffect(() => {
    setNoteError('');
    setNoteStatus('');
  }, [selectedId]);

  useEffect(() => {
    if (pendingFocusIdRef.current === selectedId) {
      pendingFocusIdRef.current = null;
      headingRef.current?.focus();
      headingRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [selectedId]);

  function applyParams(patch: Record<string, string | null>, replace = true) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace });
  }

  function handleFilterChange(patch: Partial<ModerationQueueFilters>) {
    const nextPatch: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (key === 'q') nextPatch.q = value === '' ? null : value;
      else nextPatch[key] = value === 'all' ? null : value;
    }
    applyParams(nextPatch);
  }

  function clearFilters() {
    applyParams({ q: null, category: null, evidence: null, status: null });
  }

  function handleSelectReport(id: string) {
    pendingFocusIdRef.current = id;
    if (id === selectedId && requestedReportParam === id) {
      pendingFocusIdRef.current = null;
      headingRef.current?.focus();
      return;
    }
    if (id === fallbackReport.id && id !== requestedReportParam) {
      // Selecting the default report does not need an explicit query parameter.
      if (requestedReportParam) applyParams({ report: null }, false);
      return;
    }
    applyParams({ report: id }, false);
  }

  function handleInspectedChange(checked: boolean) {
    setInspectedById((prev) => ({ ...prev, [selectedId]: checked }));
    if (checked && blockedReportId === selectedId) setBlockedReportId(null);
  }

  function handleDecision(decision: ModerationDecision) {
    if (!inspected) {
      setBlockedReportId(selectedId);
      document.getElementById('evidence-inspected-chk')?.focus();
      return;
    }
    setPending({ reportId: selectedId, reportLabel: selectedId, decision });
  }

  function handleConfirm() {
    if (!pending) return;
    const { reportId, decision } = pending;
    const resultLabel = moderationDecisionResultLabels[decision];
    setLocalActions((prev) => ({ ...prev, [reportId]: { decision, resultLabel } }));
    setPending(null);
    toast(adminModerationCopy.toast.demoAction);
  }

  function handleNoteDraftChange(value: string) {
    setNoteDrafts((prev) => ({ ...prev, [selectedId]: value }));
    if (noteError) setNoteError('');
    if (noteStatus) setNoteStatus('');
  }

  function handleSaveNote() {
    const draft = (noteDrafts[selectedId] ?? '').trim();
    if (!draft) {
      setNoteError(adminModerationCopy.review.noteEmptyError);
      return;
    }
    setLocalNotes((prev) => ({
      ...prev,
      [selectedId]: [...(prev[selectedId] ?? []), draft],
    }));
    setNoteDrafts((prev) => ({ ...prev, [selectedId]: '' }));
    setNoteError('');
    setNoteStatus(adminModerationCopy.review.noteSavedStatus);
    toast(adminModerationCopy.toast.noteSaved);
  }

  const confirmDescription = pending
    ? `${adminModerationCopy.review.confirmDescriptionPrefix}${pending.decision}${adminModerationCopy.review.confirmDescriptionMiddle}${pending.reportLabel}${adminModerationCopy.review.confirmDescriptionSuffix}`
    : '';

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 pb-12 sm:gap-7">
      <AdminModerationHeader
        totalCount={communityReports.length}
        onOpenInfo={() => setInfoOpen(true)}
      />

      <AdminModerationNotice />

      <AdminModerationSummary stats={stats} />

      <AdminModerationFilters
        filters={filters}
        resultCount={filtered.length}
        totalCount={communityReports.length}
        onChange={handleFilterChange}
        onClear={clearFilters}
      />

      <AdminModerationQueue
        reports={filtered}
        selectedId={selectedId}
        onSelect={handleSelectReport}
        onResetFilters={clearFilters}
      />

      {invalidRequestedId ? (
        <div
          id="moderation-invalid-report-notice"
          role="status"
          className="flex items-start gap-2 rounded-md border border-outline bg-surface-elevated px-4 py-3"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <p className="break-words font-body text-body-sm text-on-surface">
            {adminModerationCopy.review.invalidReportNoticePrefix}
            <span className="font-mono text-mono-sm">{invalidRequestedId}</span>
            {adminModerationCopy.review.invalidReportNoticeSuffix}
          </p>
        </div>
      ) : null}

      <AdminModerationReviewPanel
        report={selectedReport}
        headingRef={headingRef}
        localAction={localAction}
        localNotes={reportLocalNotes}
        inspected={inspected}
        onInspectedChange={handleInspectedChange}
        blockedMessage={blockedMessage}
        onDecision={handleDecision}
        noteDraft={noteDrafts[selectedId] ?? ''}
        onNoteDraftChange={handleNoteDraftChange}
        noteError={noteError}
        noteStatus={noteStatus}
        onSaveNote={handleSaveNote}
      />

      <AdminModerationInfoDialog open={infoOpen} onClose={() => setInfoOpen(false)} />

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={handleConfirm}
        title={adminModerationCopy.review.confirmTitle}
        description={confirmDescription}
        confirmLabel={adminModerationCopy.review.confirmLabel}
        cancelLabel={adminModerationCopy.review.cancelLabel}
        variant="default"
      />
    </div>
  );
}
