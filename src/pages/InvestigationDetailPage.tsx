import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CircleAlert, Info, LayoutDashboard } from 'lucide-react';
import { buttonClassName, useToast } from '@/components/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import { copyToClipboard } from '@/lib/clipboard';
import {
  detailCopy,
  formatRequestedDetailId,
  getDemoInvestigationDetailRecord,
  type DemoInvestigationDetailRecord,
  type DetailNote,
  type DetailTimelineEvent,
} from '@/data/demoInvestigationDetail';
import { InvestigationActions } from '@/features/investigation-detail/InvestigationActions';
import { InvestigationCaseManagement } from '@/features/investigation-detail/InvestigationCaseManagement';
import { InvestigationDetailHeader } from '@/features/investigation-detail/InvestigationDetailHeader';
import {
  SubmittedEvidence,
  ThreatIntelligenceReferences,
} from '@/features/investigation-detail/InvestigationEvidence';
import { InvestigationFindings } from '@/features/investigation-detail/InvestigationFindings';
import { InvestigationOverview } from '@/features/investigation-detail/InvestigationOverview';
import { InvestigationRelated } from '@/features/investigation-detail/InvestigationRelated';
import { InvestigationTimeline } from '@/features/investigation-detail/InvestigationTimeline';

interface InvestigationDetailContentProps {
  record: DemoInvestigationDetailRecord;
}

/**
 * Case-management state for one synthetic detail record. Keyed by record ID by the page so all
 * local state resets when navigating between related records. Nothing is persisted.
 */
function InvestigationDetailContent({ record }: InvestigationDetailContentProps) {
  const { toast } = useToast();
  const copy = detailCopy;
  const [status, setStatus] = useState<string>(record.status);
  const [statusSelection, setStatusSelection] = useState<string>(record.status);
  const [timeline, setTimeline] = useState<DetailTimelineEvent[]>(record.timeline);
  const [notes, setNotes] = useState<DetailNote[]>(record.notes);
  const [reviewed, setReviewed] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const localIdRef = useRef(0);

  function nextLocalId(prefix: string) {
    localIdRef.current += 1;
    return `${prefix}-${localIdRef.current}`;
  }

  function prependTimeline(title: string, description: string) {
    const event: DetailTimelineEvent = {
      id: nextLocalId('timeline-local'),
      title,
      description,
      timestamp: copy.timeline.justNow,
    };
    setTimeline((current) => [event, ...current]);
  }

  async function handleCopyId() {
    const copied = await copyToClipboard(record.id);
    toast(
      copied ? copy.actions.copyIdSuccess : copy.actions.copyIdFailed,
      copied ? undefined : { variant: 'error' },
    );
  }

  function handleMarkReviewed() {
    if (reviewed) {
      toast(copy.actions.alreadyReviewedToast);
      return;
    }
    setReviewed(true);
    prependTimeline(copy.actions.reviewedTimelineTitle, copy.actions.reviewedTimelineDescription);
    toast(copy.actions.reviewedToast);
  }

  function handleUpdateStatus() {
    const next = statusSelection;
    setStatus(next);
    prependTimeline(
      copy.actions.statusTimelineTitle,
      `${copy.caseManagement.statusTimelineDescriptionPrefix}${next}${copy.caseManagement.statusTimelineDescriptionSuffix}`,
    );
    toast(
      `${copy.caseManagement.statusToastPrefix}${next}${copy.caseManagement.statusToastSuffix}`,
    );
  }

  function handleConfirmArchive() {
    setArchiveOpen(false);
    toast(copy.actions.archiveConfirmToast);
  }

  function handleAddNote(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const note: DetailNote = {
      id: nextLocalId('note-local'),
      author: copy.caseManagement.noteAuthor,
      timestamp: copy.caseManagement.noteTimestamp,
      text: trimmed,
    };
    setNotes((current) => [note, ...current]);
    prependTimeline(copy.timeline.noteAddedTitle, copy.timeline.noteAddedDescription);
    toast(copy.caseManagement.noteAddedToast);
    return true;
  }

  return (
    <>
      <InvestigationDetailHeader
        investigationId={record.id}
        status={status}
        createdLabel={record.createdLabel}
        actions={
          <InvestigationActions
            investigationId={record.id}
            archiveOpen={archiveOpen}
            onRequestArchive={() => setArchiveOpen(true)}
            onCloseArchive={() => setArchiveOpen(false)}
            onConfirmArchive={handleConfirmArchive}
            onCopyId={handleCopyId}
            onMarkReviewed={handleMarkReviewed}
          />
        }
      />

      <div
        id="detail-demo-notice"
        role="note"
        className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          <span className="font-medium text-on-surface">{copy.demoNotice.lead}</span>{' '}
          {copy.demoNotice.body}
        </p>
      </div>

      <div id="detail-body" className="flex flex-col gap-9">
        <InvestigationOverview record={record} status={status} />

        <SubmittedEvidence record={record} />

        <InvestigationFindings record={record} />

        <ThreatIntelligenceReferences />

        <div
          id="detail-timeline-grid"
          className="grid grid-cols-1 gap-8 border-t border-outline-subtle pt-8 lg:grid-cols-12"
        >
          <InvestigationTimeline events={timeline} />
          <InvestigationCaseManagement
            statusSelection={statusSelection}
            onStatusSelectionChange={setStatusSelection}
            onUpdateStatus={handleUpdateStatus}
            onMarkReviewed={handleMarkReviewed}
            onArchiveRequest={() => setArchiveOpen(true)}
            notes={notes}
            onAddNote={handleAddNote}
          />
        </div>

        <InvestigationRelated related={record.related} />
      </div>
    </>
  );
}

function MissingRecordContent({ requestedId }: { requestedId: string }) {
  const copy = detailCopy;

  return (
    <>
      <InvestigationDetailHeader investigationId={requestedId} />
      <section
        aria-label={copy.missing.ariaLabel}
        className="flex flex-col items-center justify-center gap-gutter-sm rounded-md border border-outline px-6 py-14 text-center"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-outline bg-surface-elevated text-on-surface">
          <CircleAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="font-title text-title-md text-on-surface">{copy.missing.heading}</h2>
        <p className="max-w-lg font-body text-body-sm leading-relaxed text-on-surface-variant">
          {copy.missing.body}
        </p>
        <div className="mt-gutter-xs flex flex-wrap items-center justify-center gap-2">
          <Link
            id="missing-back-btn"
            to="/investigation-history"
            className={buttonClassName({
              variant: 'primary',
              size: 'md',
              className: '!px-gutter-md',
            })}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.missing.backLabel}</span>
          </Link>
          <Link
            id="missing-overview-btn"
            to="/overview"
            className={buttonClassName({
              variant: 'secondary',
              size: 'md',
              className: '!px-gutter-md',
            })}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
            <span>{copy.missing.overviewLabel}</span>
          </Link>
        </div>
      </section>
    </>
  );
}

/**
 * Investigation Detail screen (Phase 08), built against the approved Stitch reference
 * (desktop, tablet, mobile).
 *
 * Displays a typed synthetic demonstration record from a fixed dataset together with local-only
 * case-management interactions. Unknown or invalid investigation IDs open a clearly labelled
 * unavailable state instead of fabricating a record. No network requests, persistence, real
 * analysis, or external advisory lookups occur on this screen.
 */
export default function InvestigationDetailPage() {
  usePageTitle(detailCopy.title);

  const { id } = useParams<{ id: string }>();
  const record = getDemoInvestigationDetailRecord(id);
  const displayId = record?.id ?? formatRequestedDetailId(id);

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-9 pb-12">
      {record ? (
        <InvestigationDetailContent key={record.id} record={record} />
      ) : (
        <MissingRecordContent requestedId={displayId} />
      )}
    </div>
  );
}
